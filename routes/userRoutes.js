import express from 'express'
import { ObjectId } from 'mongodb'
import { getCollection } from '../db.js'
import { verifyToken } from '../middleware/verifyToken.js'

const router = express.Router()

router.get('/me', verifyToken, (req, res) => {
  res.send(req.user)
})

// only these three fields can be changed here, role and isBlocked are ignored on purpose
router.patch('/me', verifyToken, async (req, res) => {
  const name = String(req.body.name || '').trim()
  const phone = String(req.body.phone || '').trim()
  const image = String(req.body.image || '').trim()

  if (name.length < 2 || name.length > 50) {
    return res.status(400).send({ message: 'Name must be between 2 and 50 characters' })
  }

  if (phone && !/^\+?[0-9\s-]{7,20}$/.test(phone)) {
    return res.status(400).send({ message: 'Please enter a valid phone number' })
  }

  if (image && !/^https?:\/\/\S+$/.test(image)) {
    return res.status(400).send({ message: 'Profile image must be a valid image URL' })
  }

  await getCollection('users').updateOne(
    { _id: new ObjectId(req.user.id) },
    { $set: { name, phone, image: image || null, updatedAt: new Date() } },
  )

  res.send({ message: 'Profile updated', user: { ...req.user, name, phone, image: image || null } })
})

export default router
