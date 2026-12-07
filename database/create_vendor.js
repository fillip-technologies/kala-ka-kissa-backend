// Import database connection.
import { db } from "../config/db.js";

// Import bcrypt for password hashing.
import bcrypt from "bcryptjs";

async function createVendor() {

    try {

        // Set vendor login details.
        const username = process.env.VENDOR_USERNAME;
        const email = process.env.VENDOR_EMAIL;
        const password = process.env.VENDOR_PASSWORD;
        if (!username || !email || !password || password.length < 12 || Buffer.byteLength(password) > 72) {
            throw new Error("Set VENDOR_USERNAME, VENDOR_EMAIL and VENDOR_PASSWORD (12–72 bytes) in .env");
        }
        const owner = await db.admin.findUnique({ where: { id: 1 } });
        if (!owner) throw new Error("Seed the superadmin first");

        // Check whether the vendor already exists.
        const existingVendor = await db.admin.findUnique({
            where: { username: username }
        });

        if (existingVendor) {
            console.log("Vendor already exists.");
            return;
        }

        // Hash the password before saving it.
        const hashedPassword = await bcrypt.hash(password, 12);

        // Create vendor account in the Admin table.
        const vendor = await db.admin.create({
            data: {
                username: username,
                email: email,
                password: hashedPassword
            }
        });

        console.log("Vendor created successfully.");
        console.log("Vendor ID:", vendor.id);
        console.log("Username:", vendor.username);

    } catch (error) {

        // Display error message.
        console.error(error.message);
        process.exitCode = 1;

    } finally {

        // Close database connection.
        await db.$disconnect();

    }
}

// Execute the function.
createVendor();