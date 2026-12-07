const router = require('express').Router();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const User = require('../models/User');
const Product = require('../models/Product');
const Order = require('../models/Order');

const uploadDir = path.join(__dirname, '..', 'public', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
    }
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) return cb(null, true);
    cb(new Error('รองรับเฉพาะไฟล์รูปภาพ JPG, PNG, WEBP หรือ GIF'));
  }
});

function handleUpload(req, res, next) {
  upload.single('imageFile')(req, res, err => {
    if (!err) return next();
    const product = req.params.id ? { ...req.body, _id: req.params.id } : req.body;
    return res.status(400).render('admin/form', { product, error: err.message });
  });
}

function requireAdmin(req, res, next) {
  if (!req.session.isAdmin) return res.redirect('/admin/login');
  next();
}
function formProduct(body, file) {
  const price = Number(body.price), stock = Number(body.stock);
  const categories = ['ข้าวจานเดียว&ก๋วยเตี๋ยว', 'น้ำ&น้ำปั่น', 'อาหารแช่แข็ง'];
  const category = String(body.category || '').trim();
  if (!body.name?.trim() || !categories.includes(category) || !Number.isFinite(price) || price < 0 || !Number.isInteger(stock) || stock < 0) return null;
  const imageUrl = file ? `/uploads/${file.filename}` : (body.imageUrl || '').trim();
  return { name: body.name.trim(), description: (body.description || '').trim(), category, price, stock, imageUrl };
}
router.get('/login', (req, res) => res.render('admin/login', { error: null }));
router.post('/login', async (req, res) => {
  const user = await User.findOne({ email: String(req.body.email || '').toLowerCase() });
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.passwordHash))) {
    return res.status(401).render('admin/login', { error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });
  }
  if (user.role !== 'admin') return res.status(401).render('admin/login', { error: 'บัญชีนี้ไม่มีสิทธิ์แอดมิน' });
  req.session.regenerate(err => {
    if (err) return res.status(500).send('Session error');
    req.session.isAdmin = true;
    req.session.adminEmail = user.email;
    res.redirect('/admin');
  });
});
router.post('/logout', requireAdmin, (req, res) => req.session.destroy(() => res.redirect('/')));
router.get('/', requireAdmin, async (req, res) => {
  const q = String(req.query.q || '').slice(0, 80);
  const escaped = q.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
  const products = await Product.find(q ? { name: { $regex: escaped, $options: 'i' } } : {}).sort({ createdAt: -1 });
  res.render('admin/index', { products, q });
});
router.get('/products/new', requireAdmin, (req, res) => res.render('admin/form', { product: null, error: null }));
router.post('/products', requireAdmin, handleUpload, async (req, res) => {
  const data = formProduct(req.body, req.file);
  if (!data) return res.status(400).render('admin/form', { product: req.body, error: 'กรุณากรอกชื่อ หมวดหมู่ ราคา และสต็อกให้ถูกต้อง' });
  await Product.create(data);
  res.redirect('/admin');
});
router.get('/products/:id/edit', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  const product = await Product.findById(req.params.id);
  if (!product) return res.sendStatus(404);
  res.render('admin/form', { product, error: null });
});
router.post('/products/:id/edit', requireAdmin, handleUpload, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  const data = formProduct(req.body, req.file);
  if (!data) return res.status(400).render('admin/form', { product: { ...req.body, _id: req.params.id }, error: 'ข้อมูลสินค้าไม่ถูกต้อง' });
  await Product.findByIdAndUpdate(req.params.id, data, { runValidators: true });
  res.redirect('/admin');
});

router.post('/logout', requireAdmin, (req, res) => req.session.destroy(() => res.redirect('/')));
router.get('/', requireAdmin, async (req, res) => {
  const q = String(req.query.q || '').slice(0, 80);
  const escaped = q.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
  const products = await Product.find(q ? { name: { $regex: escaped, $options: 'i' } } : {}).sort({ createdAt: -1 });
  res.render('admin/index', { products, q });
});
router.get('/products/new', requireAdmin, (req, res) => res.render('admin/form', { product: null, error: null }));
router.post('/products', requireAdmin, async (req, res) => {
  const data = formProduct(req.body);
  if (!data) return res.status(400).render('admin/form', { product: req.body, error: 'กรุณากรอกชื่อ ราคา และสต็อกให้ถูกต้อง' });
  await Product.create(data);
  res.redirect('/admin');
});
router.get('/products/:id/edit', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  const product = await Product.findById(req.params.id);
  if (!product) return res.sendStatus(404);
  res.render('admin/form', { product, error: null });
});
router.post('/products/:id/edit', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  const data = formProduct(req.body);
  if (!data) return res.status(400).render('admin/form', { product: { ...req.body, _id: req.params.id }, error: 'ข้อมูลสินค้าไม่ถูกต้อง' });
  await Product.findByIdAndUpdate(req.params.id, data, { runValidators: true });
  res.redirect('/admin');
});
router.post('/products/:id/delete', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  await Product.findByIdAndDelete(req.params.id);
  res.redirect('/admin');
});
router.get('/orders', requireAdmin, async (req, res) => {
  const orders = await Order.find().sort({ createdAt: -1 });
  res.render('admin/order', { orders });
});
router.post('/orders/:id/preparing', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  await Order.updateOne({ _id: req.params.id, orderStatus: { $in: ['confirmed', 'preparing'] } }, { $set: { orderStatus: 'preparing' } });
  res.redirect('/admin/orders');
});
router.post('/orders/:id/confirm', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  const order = await Order.findOneAndUpdate(
    { _id: req.params.id, orderStatus: 'new' },
    { $set: { orderStatus: 'confirming' } },
    { new: true }
  );
  if (!order) return res.redirect('/admin/orders');

  const deducted = [];
  try {
    for (const item of order.items) {
      const result = await Product.updateOne(
        { _id: item.product, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } }
      );
      if (!result.modifiedCount) throw new Error(`สต็อกไม่พอ: ${item.name}`);
      deducted.push(item);
    }
    await Order.updateOne({ _id: order.id, orderStatus: 'confirming' }, { $set: { orderStatus: 'confirmed', stockDeducted: true } });
  } catch (err) {
    for (const item of deducted) await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } });
    await Order.updateOne({ _id: order.id, orderStatus: 'confirming' }, { $set: { orderStatus: 'new' } });
    console.error('Order confirmation failed:', err.message);
  }
  res.redirect('/admin/orders');
});
router.post('/orders/:id/confirm-payment', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  await Order.updateOne({ _id: req.params.id, orderStatus: { $in: ['confirmed', 'preparing', 'completed'] }, paymentStatus: 'unpaid' }, { $set: { paymentStatus: 'paid', paymentConfirmedAt: new Date(), paymentConfirmedBy: req.session.adminEmail || 'admin' } });
  res.redirect('/admin/orders');
});
router.post('/orders/:id/cancel', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  const order = await Order.findOneAndUpdate(
    { _id: req.params.id, orderStatus: { $in: ['new', 'confirmed', 'preparing'] } },
    { $set: { orderStatus: 'cancelled' } },
    { new: true }
  );
  if (order?.stockDeducted) {
    for (const item of order.items) await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } });
    await Order.updateOne({ _id: order.id }, { $set: { stockDeducted: false } });
  }
  res.redirect('/admin/orders');
});
module.exports = router;
