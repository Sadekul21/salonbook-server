import express from 'express'
import { ObjectId } from 'mongodb'
import { getCollection } from '../db.js'
import { verifyToken } from '../middleware/verifyToken.js'

const router = express.Router()

// so a search like "beard (trim)" doesn't break the regex
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// GET /services?search=beard&category=Beard%20Grooming&sort=asc&limit=6
router.get('/', async (req, res) => {
  const { search, category, sort, limit } = req.query
  const query = { status: 'active' }

  if (search) {
    query.serviceName = { $regex: escapeRegex(search.trim()), $options: 'i' }
  }

  if (category && category !== 'All') {
    query.category = category
  }

  let sortBy = { createdAt: -1 }
  if (sort === 'asc') sortBy = { price: 1 }
  if (sort === 'desc') sortBy = { price: -1 }

  const servicesCollection = getCollection('services')
  let cursor = servicesCollection.find(query).sort(sortBy)

  const limitNumber = parseInt(limit)
  if (limitNumber > 0) {
    cursor = cursor.limit(limitNumber)
  }

  const services = await cursor.toArray()
  res.send(services)
})

// GET /services/:id — the details page is protected, so a token is required
router.get('/:id', verifyToken, async (req, res) => {
  const { id } = req.params

  if (!ObjectId.isValid(id)) {
    return res.status(400).send({ message: 'Invalid service id' })
  }

  const service = await getCollection('services').findOne({ _id: new ObjectId(id) })

    // inactive services are hidden from everyone except the admin
  if (!service || (service.status !== 'active' && req.user.role !== 'admin')) {
    return res.status(404).send({ message: 'Service not found' })
  }

  res.send(service)
})

export default router
