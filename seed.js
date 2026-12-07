require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./models/User');
const Product = require('./models/Product');
(async () => {
  if (!process.env.MONGODB_URI || !process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) throw new Error('ตั้งค่า .env ก่อน');
  await mongoose.connect(process.env.MONGODB_URI);
  const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
  await User.updateOne({ email: process.env.ADMIN_EMAIL.toLowerCase() }, { $set: { passwordHash, role: 'admin' } }, { upsert: true });
  if (await Product.countDocuments() === 0) {
    await Product.insertMany([
      { name: 'Keyboard', description: 'Mechanical keyboard', category: 'Computer', price: 590, stock: 12 },
      { name: 'Mouse', description: 'Wireless mouse', category: 'Computer', price: 350, stock: 20 },
      { name: 'Headset', description: 'USB headset', category: 'Audio', price: 890, stock: 8 }
    ]);
  }
  console.log('Seed complete');
  await mongoose.disconnect();
})().catch(e => { console.error(e); process.exit(1); });