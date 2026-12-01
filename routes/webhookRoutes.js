import express from 'express'
import { ObjectId } from 'mongodb'
import { connectDB, getCollection } from '../db.js'
import { stripe } from '../utils/stripe.js'

const router = express.Router()

const saveTransaction = async (session, status) => {
  const transactions = getCollection('transactions')

  // Stripe can send the same event more than once
  const existing = await transactions.findOne({ stripeSessionId: session.id })
  if (existing) return

  const appointmentId = new ObjectId(session.metadata.appointmentId)

  await transactions.insertOne({
    appointmentId,
    customerId: new ObjectId(session.metadata.customerId),
    amount: session.amount_total / 100,
    currency: session.currency,
    stripeSessionId: session.id,
    status,
    createdAt: new Date(),
  })

  if (status === 'paid') {
    await getCollection('appointments').updateOne(
      { _id: appointmentId, status: 'confirmed' },
      { $set: { paymentStatus: 'paid', paidAt: new Date() } },
    )
  }
}

router.post('/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  let event
  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      req.headers['stripe-signature'],
      process.env.STRIPE_WEBHOOK_SECRET,
    )
  } catch (error) {
    console.error('Webhook signature check failed:', error.message)
    return res.status(400).send({ message: 'Invalid webhook signature' })
  }

  await connectDB()
  const session = event.data.object

  if (event.type === 'checkout.session.completed' && session.payment_status === 'paid') {
    await saveTransaction(session, 'paid')
  }

  if (event.type === 'checkout.session.async_payment_failed') {
    await saveTransaction(session, 'failed')
  }

  res.send({ received: true })
})

export default router
