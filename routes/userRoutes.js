import express from 'express'
import { verifyToken } from '../middleware/verifyToken.js'

const router = express.Router()

// GET /users/me — the signed-in user's own info, read from the database
router.get('/me', verifyToken, (req, res) => {
  res.send(req.user)
})

export default router
