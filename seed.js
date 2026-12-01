import 'dotenv/config'
import { connectDB, getCollection } from './db.js'

const services = [
  {
    serviceName: 'Classic Haircut',
    category: 'Haircut & Styling',
    description:
      'Consultation, precision cut and a clean, styled finish. Your barber talks through the look you want, cuts with clippers and scissors, then washes and styles your hair so it sits right when you leave.',
    price: 25,
    duration: 45,
    image: '/images/services/classic-haircut.jpg',
  },
  {
    serviceName: 'Beard Grooming',
    category: 'Beard Grooming',
    description:
      'Shape, line-up and trim with scissors for a sharp beard. Includes a neckline and cheek line-up, a scissor trim to even out the length and a light beard oil to finish.',
    price: 20,
    duration: 30,
    image: '/images/services/beard-grooming.jpg',
  },
  {
    serviceName: 'Hair Coloring',
    category: 'Hair Coloring',
    description:
      'Colour or grey blending applied and finished by hand. We match the shade to your skin tone and natural colour, apply it evenly and finish with a wash and style.',
    price: 45,
    duration: 75,
    image: '/images/services/hair-coloring.jpg',
  },
  {
    serviceName: "Men's Facial",
    category: 'Facial & Skincare',
    description:
      'Cleanse, mask and moisturise to refresh tired skin. A deep cleanse and gentle exfoliation are followed by a face mask and moisturiser suited to your skin type.',
    price: 35,
    duration: 40,
    image: '/images/services/mens-facial.jpg',
  },
  {
    serviceName: 'Head Massage',
    category: 'Head Massage & Spa',
    description:
      'Slow scalp, temple and neck massage to unwind. A relaxing session that eases tension in the head, neck and shoulders, finished with a warm towel.',
    price: 20,
    duration: 25,
    image: '/images/services/head-massage.jpg',
  },
  {
    serviceName: 'Hot Towel Shave',
    category: 'Beard Grooming',
    description:
      'Hot towel, straight-razor shave and a cooling finish. Warm towels open the pores, then a close straight-razor shave is followed by a cold towel and soothing balm.',
    price: 25,
    duration: 35,
    image: '/images/services/hot-towel-shave.jpg',
  },
]

async function seedServices() {
  await connectDB()
  const servicesCollection = getCollection('services')

  const count = await servicesCollection.countDocuments()
  if (count > 0) {
    console.log(`services collection already has ${count} services, nothing added`)
    process.exit(0)
  }

  const now = new Date()
  const docs = services.map((service) => ({
    ...service,
    status: 'active',
    createdAt: now,
  }))

  const result = await servicesCollection.insertMany(docs)
  console.log(`Added ${result.insertedCount} services`)
  process.exit(0)
}

seedServices().catch((error) => {
  console.error('Seeding failed:', error.message)
  process.exit(1)
})
