import jwt from 'jsonwebtoken'
import { getCollection } from '../db.js'

export async function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).send({ message: 'Unauthorized: token missing' })
  }

  const token = authHeader.split(' ')[1]

  let decoded
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET)
  } catch {
    return res.status(401).send({ message: 'Unauthorized: invalid or expired token' })
  }

  const user = await getCollection('users').findOne({ email: decoded.email })

  if (!user) {
    return res.status(401).send({ message: 'Unauthorized: user not found' })
  }
  
  if (user.isBlocked) {
    return res.status(403).send({ message: 'Your account has been blocked', blocked: true })
  }

  req.user = {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    image: user.image || null,
    phone: user.phone || '',
    role: user.role || 'customer',
    isBlocked: user.isBlocked || false,
  }

  next()
}

export function verifyAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    return res.status(403).send({ message: 'Forbidden: admin only' })
  }
  next()
}

export function verifyCustomer(req, res, next) {
  if (req.user?.role !== 'customer') {
    return res.status(403).send({ message: 'Forbidden: customers only' })
  }
  next()
}
