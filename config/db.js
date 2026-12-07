// File: config/db.js
// Purpose: Configure the shared database connection.

import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
export const db = new PrismaClient()
