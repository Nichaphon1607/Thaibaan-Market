const router = require('express').Router();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');
const Order = require('../models/Order');
const { notifyCancelOrder } = require('../utils/mailer');

function safeNext(value) {
  const path = String(value || '/my/orders');
  return path.startsWith('/') && !path.startsWith('//') ? path : '/my/orders';
}
function requireCustomer(req, res, next) {
  if (!req.session.customer) return res.redirect('/login?next=%2Fmy%2Forders');
  next();
}
function setRememberCookie(req, remember) {
  req.session.cookie.maxAge = remember ? 30 * 24 * 60 * 60 * 1000 : null;
}

router.get('/login', (req, res) => {
  if (req.session.customer) return res.redirect('/my/orders');
  res.render('auth/login', { error: null, next: safeNext(req.query.next) });
});
router.post('/login', async (req, res) => {
  const phone = String(req.body.phone || '').replace(/\D/g, '');
  const next = safeNext(req.body.next);
  const user = await User.findOne({ phone, role: 'customer' });
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.passwordHash))) {
    return res.status(401).render('auth/login', { error: 'เบอร์โทรหรือรหัสผ่านไม่ถูกต้อง', next });
  }
  const cart = req.session.cart || {};
  req.session.regenerate(err => {
    if (err) return res.status(500).send('เกิดข้อผิดพลาดในการเข้าสู่ระบบ');
    req.session.customer = { id: String(user.id), name: user.name, phone: user.phone, address: user.address || '' };
    req.session.cart = cart;
    setRememberCookie(req, req.body.remember === 'on');
    res.redirect(next);
  });
});
router.get('/register', (req, res) => {
  if (req.session.customer) return res.redirect('/my/orders');
  res.render('auth/register', { error: null, form: {}, next: safeNext(req.query.next) });
});
router.post('/register', async (req, res) => {
  const name = String(req.body.name || '').trim();
  const address = String(req.body.address || '').trim();
  const phone = String(req.body.phone || '').replace(/\D/g, '');
  const password = String(req.body.password || '');
  const next = safeNext(req.body.next);
  const form = { name, address, phone };
  if (!name || name.length > 100 || !address || address.length > 500 || !/^0\d{9}$/.test(phone) || password.length < 8) {
    return res.status(400).render('auth/register', { error: 'กรุณากรอกชื่อ ที่อยู่จัดส่ง เบอร์โทร 10 หลัก และรหัสผ่านอย่างน้อย 8 ตัวอักษรให้ถูกต้อง', form, next });
  }
  try {
    const cart = req.session.cart || {};
    const user = await User.create({ name, address, phone, email: `${phone}@customer.local`, passwordHash: await bcrypt.hash(password, 12), role: 'customer' });
    req.session.regenerate(err => {
      if (err) return res.status(500).send('เกิดข้อผิดพลาดในการสมัครสมาชิก');
      req.session.customer = { id: String(user.id), name: user.name, phone: user.phone, address: user.address };
      req.session.cart = cart;
      setRememberCookie(req, req.body.remember === 'on');
      res.redirect(next);
    });
  } catch (err) {
    if (err.code === 11000) return res.status(409).render('auth/register', { error: 'เบอร์โทรนี้มีบัญชีแล้ว กรุณาเข้าสู่ระบบ', form, next });
    throw err;
  }
});
router.post('/logout', requireCustomer, (req, res) => req.session.destroy(() => res.redirect('/')));

router.get('/my/orders', requireCustomer, async (req, res) => {
  const orders = await Order.find({ user: req.session.customer.id }).sort({ createdAt: -1 });
  res.render('shop/orders', { orders });
});
router.post('/my/orders/:id/cancel', requireCustomer, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  const order = await Order.findOneAndUpdate(
    { _id: req.params.id, user: req.session.customer.id, orderStatus: 'new', paymentStatus: 'unpaid', stockDeducted: false },
    { $set: { orderStatus: 'cancelled' } },
    { new: true }
  );
  if (!order) return res.redirect('/my/orders');
  notifyCancelOrder(order).catch(err => console.error('Cancel email notify failed:', err.message));
  res.redirect('/my/orders');
});

module.exports = router;
