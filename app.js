require('dotenv').config();
const express = require('express');
const session = require('express-session');
const mongoose = require('mongoose');
const path = require('path');
const shopRoutes = require('./routes/shop');
const adminRoutes = require('./routes/admin');
const authRoutes = require('./routes/auth');
 
const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'dev-only-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax' }
}));
app.use((req, res, next) => {
  res.locals.isAdmin = req.session.isAdmin === true;
  res.locals.customer = req.session.customer || null;
  res.locals.cartNotice = req.session.cartNotice || null;
  delete req.session.cartNotice;
  res.locals.cartCount = Object.values(req.session.cart || {}).reduce((a, b) => a + b, 0);
  next();
});
app.use('/', shopRoutes);
app.use('/', authRoutes);
app.use('/admin', adminRoutes);
app.use((req, res) => res.status(404).send('404 Not Found'));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send('เกิดข้อผิดพลาดภายในระบบ: ' + err.message);
});
 
async function start() {
  if (!process.env.MONGODB_URI) throw new Error('กรุณาตั้งค่า MONGODB_URI ใน .env');
  await mongoose.connect(process.env.MONGODB_URI);
  app.listen(process.env.PORT || 3000, () => console.log('Open http://localhost:' + (process.env.PORT || 3000)));
}
start().catch(err => { console.error(err.message); process.exit(1); });
