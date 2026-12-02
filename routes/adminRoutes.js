import express from 'express'
import { ObjectId } from 'mongodb'
import { getCollection } from '../db.js'
import { verifyToken, verifyAdmin } from '../middleware/verifyToken.js'
import { CATEGORIES } from '../utils/categories.js'

const router = express.Router()

router.use(verifyToken, verifyAdmin)

const validateService = (body, isUpdate = false) => {
  const serviceName = String(body.serviceName || '').trim()
  const category = String(body.category || '')
  const description = String(body.description || '').trim()
  const price = Number(body.price)
  const duration = Number(body.duration)
  const image = String(body.image || '').trim()
  const status = body.status === 'inactive' ? 'inactive' : 'active'

  if (serviceName.length < 3 || serviceName.length > 80) {
    return { error: 'Service name must be between 3 and 80 characters' }
  }
  if (!CATEGORIES.includes(category)) {
    return { error: 'Please choose a valid category' }
  }
  if (description.length < 10 || description.length > 1000) {
    return { error: 'Description must be between 10 and 1000 characters' }
  }
  if (!Number.isFinite(price) || price <= 0) {
    return { error: 'Price must be a positive number' }
  }
  if (!Number.isInteger(duration) || duration <= 0) {
    return { error: 'Duration must be a positive whole number of minutes' }
  }
  if (!isUpdate && !image) {
    return { error: 'Please upload a service image' }
  }
  if (image && !/^https:\/\/\S+$/.test(image)) {
    return { error: 'Service image must be an uploaded image' }
  }

  const service = { serviceName, category, description, price, duration, status }
  if (image) service.image = image
  return { service }
}

router.get('/stats', async (req, res) => {
  const [customers, activeServices, appointmentCounts, payments] = await Promise.all([
    getCollection('users').countDocuments({ role: { $ne: 'admin' } }),
    getCollection('services').countDocuments({ status: 'active' }),
    getCollection('appointments')
      .aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }])
      .toArray(),
    getCollection('transactions')
      .aggregate([
        { $match: { status: 'paid' } },
        { $group: { _id: null, count: { $sum: 1 }, revenue: { $sum: '$amount' } } },
      ])
      .toArray(),
  ])

  const appointments = { total: 0, pending: 0, confirmed: 0, cancelled: 0 }
  appointmentCounts.forEach((item) => {
    appointments[item._id] = item.count
    appointments.total += item.count
  })

  res.send({
    customers,
    activeServices,
    totalAppointments: appointments.total,
    pendingAppointments: appointments.pending,
    confirmedAppointments: appointments.confirmed,
    successfulPayments: payments[0]?.count || 0,
    revenue: payments[0]?.revenue || 0,
  })
})

router.get('/services', async (req, res) => {
  const services = await getCollection('services').find().sort({ createdAt: -1 }).toArray()
  res.send(services)
})

router.post('/services', async (req, res) => {
  const { service, error } = validateService(req.body)
  if (error) return res.status(400).send({ message: error })

  const result = await getCollection('services').insertOne({ ...service, createdAt: new Date() })
  res.status(201).send({ message: 'Service added', insertedId: result.insertedId })
})

router.put('/services/:id', async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(400).send({ message: 'Invalid service id' })
  }

  const { service, error } = validateService(req.body, true)
  if (error) return res.status(400).send({ message: error })

  const result = await getCollection('services').updateOne(
    { _id: new ObjectId(req.params.id) },
    { $set: { ...service, updatedAt: new Date() } },
  )

  if (result.matchedCount === 0) {
    return res.status(404).send({ message: 'Service not found' })
  }
  res.send({ message: 'Service updated' })
})

router.patch('/services/:id/status', async (req, res) => {
  const { status } = req.body

  if (!ObjectId.isValid(req.params.id) || !['active', 'inactive'].includes(status)) {
    return res.status(400).send({ message: 'Invalid request' })
  }

  const result = await getCollection('services').updateOne(
    { _id: new ObjectId(req.params.id) },
    { $set: { status, updatedAt: new Date() } },
  )

  if (result.matchedCount === 0) {
    return res.status(404).send({ message: 'Service not found' })
  }
  res.send({ message: `Service is now ${status}` })
})

router.delete('/services/:id', async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(400).send({ message: 'Invalid service id' })
  }

  const serviceId = new ObjectId(req.params.id)

  const activeBooking = await getCollection('appointments').findOne({
    serviceId,
    status: { $in: ['pending', 'confirmed'] },
  })

  if (activeBooking) {
    return res.status(409).send({
      message: 'This service has pending or confirmed appointments. Deactivate it instead of deleting.',
    })
  }

  const result = await getCollection('services').deleteOne({ _id: serviceId })

  if (result.deletedCount === 0) {
    return res.status(404).send({ message: 'Service not found' })
  }
  res.send({ message: 'Service deleted' })
})
const appointmentDetails = [
  { $lookup: { from: 'services', localField: 'serviceId', foreignField: '_id', as: 'service' } },
  { $lookup: { from: 'users', localField: 'customerId', foreignField: '_id', as: 'customer' } },
  { $unwind: { path: '$service', preserveNullAndEmptyArrays: true } },
  { $unwind: { path: '$customer', preserveNullAndEmptyArrays: true } },
  {
    $project: {
      appointmentDate: 1,
      timeSlot: 1,
      message: 1,
      servicePrice: 1,
      paymentStatus: 1,
      status: 1,
      createdAt: 1,
      serviceName: { $ifNull: ['$service.serviceName', 'Service removed'] },
      serviceImage: { $ifNull: ['$service.image', '/images/logo.png'] },
      category: { $ifNull: ['$service.category', '-'] },
      duration: '$service.duration',
      customerName: { $ifNull: ['$customer.name', 'Deleted user'] },
      customerEmail: '$customer.email',
      customerPhone: '$customer.phone',
      customerImage: '$customer.image',
    },
  },
]

router.get('/appointments', async (req, res) => {
  const { status } = req.query
  const match = ['pending', 'confirmed', 'cancelled'].includes(status) ? { status } : {}

  const appointments = await getCollection('appointments')
    .aggregate([{ $match: match }, { $sort: { createdAt: -1 } }, ...appointmentDetails])
    .toArray()

  res.send(appointments)
})

const updateAppointmentStatus = async (req, res, allowedFrom, newStatus) => {
  if (!ObjectId.isValid(req.params.id)) {
    return res.status(400).send({ message: 'Invalid appointment id' })
  }

  const appointments = getCollection('appointments')
  const appointment = await appointments.findOne({ _id: new ObjectId(req.params.id) })

  if (!appointment) {
    return res.status(404).send({ message: 'Appointment not found' })
  }

  if (!allowedFrom.includes(appointment.status)) {
    return res.status(400).send({ message: `A ${appointment.status} appointment can't be ${newStatus}` })
  }

  await appointments.updateOne(
    { _id: appointment._id, status: { $in: allowedFrom } },
    { $set: { status: newStatus, updatedAt: new Date() } },
  )

  res.send({ message: `Appointment ${newStatus}` })
}

router.patch('/appointments/:id/confirm', (req, res) =>
  updateAppointmentStatus(req, res, ['pending'], 'confirmed'),
)

router.patch('/appointments/:id/cancel', (req, res) =>
  updateAppointmentStatus(req, res, ['pending', 'confirmed'], 'cancelled'),
)

export default router
