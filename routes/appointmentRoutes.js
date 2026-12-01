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

export default router
