// File: database/seed.js
// Purpose: Initialize database records for the application.

import { db } from '../config/db.js'
import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import { seedPublicContent } from './seed-public.js'
try {
  const username = process.env.ADMIN_USERNAME || 'admin'
  const email = process.env.ADMIN_EMAIL || 'admin@example.com'
  if (!(await db.admin.findUnique({where:{username}}))) {
    // Generate a strong first-use password if none was configured.
    const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(18).toString('base64url')
    if (password.length < 12 || Buffer.byteLength(password)>72) throw Error('ADMIN_PASSWORD must be 12–72 bytes')
    await db.admin.create({data:{username,email,password:await bcrypt.hash(password,12)}})
    console.log('Admin created:',username, process.env.ADMIN_PASSWORD ? '(configured password)' : `Generated password: ${password}`)
  }
  if (!(await db.banner.count())) await db.banner.create({data:{tagline:'— हर कलाकार का हिस्सा —',title:'kala ka',accent:'kissa',subtitle:'The story behind every creation',image:'/admin-assets/defaults/hero.png'}})
  if (!(await db.craft.count())) await db.craft.createMany({data:[['DANCE','Nritya','The rhythm of expressions & movement','dance'],['POTTERY','Mitti','Earth moulded by patient hands','pottery'],['MUSIC','Sangeet','Echoes of wood, brass & strings','music'],['PAINTING','Chitrakala','Pigments born from stone & flora','painting'],['SINGING','Swar','Voices that carry a thousand stories','singhing'],['DIVINE ART','Leela','Tales of Krishna in colour & line','krishna-art-painting']].map(([category,title,subtitle,img],i)=>({category,title,subtitle,image:`/admin-assets/defaults/${img}.jpg`,sortOrder:i+1}))})
  await seedPublicContent()
  console.log('Seed complete')
} catch(e) { console.error(e.message); process.exitCode=1 } finally { await db.$disconnect() }
