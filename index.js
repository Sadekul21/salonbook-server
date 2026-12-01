import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { connectDB } from './db.js'
import serviceRoutes from './routes/serviceRoutes.js'
import userRoutes from './routes/userRoutes.js'
import appointmentRoutes from './routes/appointmentRoutes.js'
import paymentRoutes from './routes/paymentRoutes.js'

const app = express()
const port = process.env.PORT || 5000

// only our own client is allowed to call this API
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:3000')
  .split(',')
  .map((url) => url.trim())

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
)
app.use(express.json())

app.get('/', (req, res) => {
  res.send({ message: 'SalonBook server is running' })
})

// make sure MongoDB is connected before any route below runs
app.use(async (req, res, next) => {
  try {
    await connectDB()
    next()
  } catch (error) {
    console.error('Could not connect to MongoDB:', error.message)
    res.status(500).send({ message: 'Database connection failed' })
  }
})

app.get('/health', (req, res) => {
  res.send({ message: 'Server and database are working' })
})
  app.use('/services', serviceRoutes)
  app.use('/users', userRoutes)
  app.use('/appointments', appointmentRoutes)
  app.use('/payments', paymentRoutes)
// unknown routes
app.use((req, res) => {
  res.status(404).send({ message: 'Route not found' })
})

// anything that throws inside a route ends up here
app.use((error, req, res, next) => {
  console.error(error)
  res.status(500).send({ message: 'Something went wrong on the server' })
})

if (!process.env.VERCEL) {
  app.listen(port, () => {
    console.log(`SalonBook server listening on port ${port}`)
  })
}

export default app
