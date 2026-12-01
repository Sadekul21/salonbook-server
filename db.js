import { MongoClient, ServerApiVersion } from 'mongodb'

const uri = process.env.MONGODB_URI
const dbName = process.env.DB_NAME || 'salonbook'

// keep one client for the whole app so we don't open a new
// connection on every request (important on Vercel too)
let client
let db

export async function connectDB() {
  if (db) return db

  if (!uri) {
    throw new Error('MONGODB_URI is missing in .env')
  }

  client = new MongoClient(uri, {
    serverApi: {
      version: ServerApiVersion.v1,
      strict: true,
      deprecationErrors: true,
    },
  })

  await client.connect()
  db = client.db(dbName)
  return db
}

// small helper so routes can write getCollection('services')
export function getCollection(name) {
  if (!db) {
    throw new Error('Database is not connected yet')
  }
  return db.collection(name)
}
