import express from 'express'
import { ObjectId } from 'mongodb'
import { getCollection } from '../db.js'
import { verifyToken, verifyCustomer } from '../middleware/verifyToken.js'
import { TIME_SLOTS } from '../utils/timeSlots.js'

const router = express.Router()

const ACTIVE_STATUSES = ['pending', 'confirmed']

// yyyy-mm-dd for "yesterday", so a customer in another time zone can still pick their today
const getMinDate = () => {
  const date = new Date()
  date.setDate(date.getDate() - 1)
  return date.toISOString().split('T')[0]
}

// GET /appointments/booked-slots?serviceId=...&date=2026-12-10
router.get('/booked-slots', verifyToken, async (req, res) => {
  const { serviceId, date } = req.query

  if (!ObjectId.isValid(serviceId) || !date) {
    return res.status(400).send({ message: 'serviceId and date are required' })
  }

  const booked = await getCollection('appointments')
    .find({
      serviceId: new ObjectId(serviceId),
      appointmentDate: date,
      status: { $in: ACTIVE_STATUSES },
    })
    .project({ timeSlot: 1 })
    .toArray()

  res.send(booked.map((item) => item.timeSlot))
})

// POST /appointments — customer sends an appointment request
router.post('/', verifyToken, verifyCustomer, async (req, res) => {
  const { serviceId, appointmentDate, timeSlot, message = '' } = req.body

  if (!ObjectId.isValid(serviceId)) {
    return res.status(400).send({ message: 'Invalid service id' })
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate || '') || appointmentDate < getMinDate()) {
    return res.status(400).send({ message: 'Please choose today or a later date' })
  }

  if (!TIME_SLOTS.includes(timeSlot)) {
    return res.status(400).send({ message: 'Please choose one of the available time slots' })
  }

  if (message.length > 500) {
    return res.status(400).send({ message: 'Message can be at most 500 characters' })
  }

  const service = await getCollection('services').findOne({ _id: new ObjectId(serviceId) })

  if (!service || service.status !== 'active') {
    return res.status(400).send({ message: 'This service is not available for booking' })
  }

  const appointmentsCollection = getCollection('appointments')
  const customerId = new ObjectId(req.user.id)

  // the same customer can't be in two chairs at once
  const customerBusy = await appointmentsCollection.findOne({
    customerId,
    appointmentDate,
    timeSlot,
    status: { $in: ACTIVE_STATUSES },
  })

  if (customerBusy) {
    return res.status(409).send({
      message: `You already have an active appointment at ${timeSlot} on this date. Pick another slot.`,
    })
  }

  // and the same service slot can't be booked twice
  const slotTaken = await appointmentsCollection.findOne({
    serviceId: service._id,
    appointmentDate,
    timeSlot,
    status: { $in: ACTIVE_STATUSES },
  })

  if (slotTaken) {
    return res.status(409).send({ message: 'This time slot was just booked. Please pick another one.' })
  }

  const appointment = {
    serviceId: service._id,
    customerId,
    appointmentDate,
    timeSlot,
    message: message.trim(),
    servicePrice: service.price,
    paymentStatus: 'unpaid',
    status: 'pending',
    createdAt: new Date(),
  }

  const result = await appointmentsCollection.insertOne(appointment)
  res.status(201).send({ message: 'Appointment request sent', insertedId: result.insertedId })
})
const withService = [
  {
    $lookup: {
      from: 'services',
      localField: 'serviceId',
      foreignField: '_id',
      as: 'service',
    },
  },
  { $unwind: { path: '$service', preserveNullAndEmptyArrays: true } },
  {
    $project: {
      appointmentDate: 1,
      timeSlot: 1,
      message: 1,
      servicePrice: 1,
      paymentStatus: 1,
      status: 1,
      createdAt: 1,
      serviceId: 1,
      serviceName: { $ifNull: ['$service.serviceName', 'Service removed'] },
      serviceImage: { $ifNull: ['$service.image', '/images/logo.png'] },
      category: { $ifNull: ['$service.category', '-'] },
      duration: '$service.duration',
    },
  },
]

router.get('/my', verifyToken, verifyCustomer, async (req, res) => {
  const appointments = await getCollection('appointments')
    .aggregate([
      { $match: { customerId: new ObjectId(req.user.id) } },
      { $sort: { createdAt: -1 } },
      ...withService,
    ])
    .toArray()

  res.send(appointments)
})

router.get('/my/stats', verifyToken, verifyCustomer, async (req, res) => {
  const counts = await getCollection('appointments')
    .aggregate([
      { $match: { customerId: new ObjectId(req.user.id) } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ])
    .toArray()

  const stats = { total: 0, pending: 0, confirmed: 0, cancelled: 0 }
  counts.forEach((item) => {
    stats[item._id] = item.count
    stats.total += item.count
  })

  res.send(stats)
})

router.get('/my/:id', verifyToken, verifyCustomer, async (req, res) => {
  const { id } = req.params

  if (!ObjectId.isValid(id)) {
    return res.status(400).send({ message: 'Invalid appointment id' })
  }

  const [appointment] = await getCollection('appointments')
    .aggregate([
      { $match: { _id: new ObjectId(id), customerId: new ObjectId(req.user.id) } },
      ...withService,
    ])
    .toArray()

  if (!appointment) {
    return res.status(404).send({ message: 'Appointment not found' })
  }

  res.send(appointment)
})

router.patch('/my/:id/cancel', verifyToken, verifyCustomer, async (req, res) => {
  const { id } = req.params

  if (!ObjectId.isValid(id)) {
    return res.status(400).send({ message: 'Invalid appointment id' })
  }

  const appointmentsCollection = getCollection('appointments')
  const filter = { _id: new ObjectId(id), customerId: new ObjectId(req.user.id) }
  const appointment = await appointmentsCollection.findOne(filter)

  if (!appointment) {
    return res.status(404).send({ message: 'Appointment not found' })
  }

  if (appointment.status !== 'pending') {
    return res.status(400).send({ message: `A ${appointment.status} appointment can't be cancelled` })
  }

  await appointmentsCollection.updateOne(
    { ...filter, status: 'pending' },
    { $set: { status: 'cancelled', updatedAt: new Date() } },
  )

  res.send({ message: 'Appointment cancelled' })
})

export default router
