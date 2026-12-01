import express from 'express'
import { ObjectId } from 'mongodb'
import { getCollection } from '../db.js'
import { verifyToken, verifyCustomer } from '../middleware/verifyToken.js'
import { stripe } from '../utils/stripe.js'

const router = express.Router()

const clientUrl = () => (process.env.CLIENT_URL || 'http://localhost:3000').split(',')[0].trim()

router.post('/create-checkout-session', verifyToken, verifyCustomer, async (req, res) => {
  const { appointmentId } = req.body

  if (!ObjectId.isValid(appointmentId)) {
    return res.status(400).send({ message: 'Invalid appointment id' })
  }

  const appointment = await getCollection('appointments').findOne({
    _id: new ObjectId(appointmentId),
    customerId: new ObjectId(req.user.id),
  })

  if (!appointment) {
    return res.status(404).send({ message: 'Appointment not found' })
  }

  if (appointment.status !== 'confirmed') {
    return res.status(400).send({ message: 'Only confirmed appointments can be paid' })
  }

  if (appointment.paymentStatus === 'paid') {
    return res.status(400).send({ message: 'This appointment is already paid' })
  }

  const service = await getCollection('services').findOne({ _id: appointment.serviceId })

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer_email: req.user.email,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: Math.round(appointment.servicePrice * 100),
          product_data: {
            name: service?.serviceName || 'Salon appointment',
            description: `${appointment.appointmentDate} at ${appointment.timeSlot}`,
          },
        },
      },
    ],
    metadata: {
      appointmentId: appointment._id.toString(),
      customerId: req.user.id,
    },
    success_url: `${clientUrl()}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${clientUrl()}/payment/cancel`,
  })

  res.send({ url: session.url })
})

router.get('/session/:sessionId', verifyToken, verifyCustomer, async (req, res) => {
  let session
  try {
    session = await stripe.checkout.sessions.retrieve(req.params.sessionId)
  } catch {
    return res.status(404).send({ message: 'Payment session not found' })
  }

  if (session.metadata?.customerId !== req.user.id) {
    return res.status(404).send({ message: 'Payment session not found' })
  }

  const appointment = await getCollection('appointments').findOne({
    _id: new ObjectId(session.metadata.appointmentId),
  })
  const service = appointment
    ? await getCollection('services').findOne({ _id: appointment.serviceId })
    : null

  // the success page only reads this; the webhook is what marks the appointment as paid
  res.send({
    paymentStatus: appointment?.paymentStatus || 'unpaid',
    amount: session.amount_total / 100,
    currency: session.currency,
    serviceName: service?.serviceName || 'Salon appointment',
    appointmentDate: appointment?.appointmentDate,
    timeSlot: appointment?.timeSlot,
  })
})
router.get('/my', verifyToken, verifyCustomer, async (req, res) => {
  const transactions = await getCollection('transactions')
    .aggregate([
      { $match: { customerId: new ObjectId(req.user.id) } },
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: 'appointments',
          localField: 'appointmentId',
          foreignField: '_id',
          as: 'appointment',
        },
      },
      { $unwind: { path: '$appointment', preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: 'services',
          localField: 'appointment.serviceId',
          foreignField: '_id',
          as: 'service',
        },
      },
      { $unwind: { path: '$service', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          amount: 1,
          currency: 1,
          stripeSessionId: 1,
          status: 1,
          createdAt: 1,
          appointmentDate: '$appointment.appointmentDate',
          timeSlot: '$appointment.timeSlot',
          serviceName: { $ifNull: ['$service.serviceName', 'Service removed'] },
        },
      },
    ])
    .toArray()

  res.send(transactions)
})

export default router
