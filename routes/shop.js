const router = require('express').Router();
const mongoose = require('mongoose');
const generatePromptPayPayload = require('promptpay-qr');
const QRCode = require('qrcode');
const Product = require('../models/Product');
const Order = require('../models/Order');
const User = require('../models/User');
const { notifyNewOrder } = require('../utils/mailer');

function getPromptPayId() {
  const digits = String(process.env.PROMPTPAY_ID || '').replace(/\D/g, '');
  return /^\d{10}$/.test(digits) || /^\d{13}$/.test(digits) ? digits : null;
}

router.get('/', async (req, res) => {
  const q = String(req.query.q || '').slice(0, 80);
  const categories = ['ข้าวจานเดียว&ก๋วยเตี๋ยว', 'น้ำ&น้ำปั่น', 'อาหารแช่แข็ง'];
  const activeCategory = categories.includes(String(req.query.category || '')) ? String(req.query.category) : '';
  const escaped = q.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
  const filter = {};
  if (q) filter.name = { $regex: escaped, $options: 'i' };
  if (activeCategory) filter.category = activeCategory;
  const products = await Product.find(filter).sort({ createdAt: -1 });
  res.render('shop/index', { products, q, activeCategory });
});

router.get('/contact', (req, res) => {
  res.render('shop/contact');
});

router.post('/cart/add/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
  const product = await Product.findById(req.params.id);
  if (!product || product.stock < 1) {
    if (req.get('X-Requested-With') === 'fetch') return res.status(400).json({ ok: false, message: 'สินค้าหมดหรือไม่พบสินค้า' });
    return res.status(400).send('สินค้าหมดหรือไม่พบสินค้า');
  }
  const cart = req.session.cart || {};
  cart[product.id] = Math.min((cart[product.id] || 0) + 1, product.stock);
  req.session.cart = cart;
  const message = `เพิ่ม ${product.name} ลงตะกร้าแล้ว`;
  const cartCount = Object.values(cart).reduce((a, b) => a + b, 0);
  if (req.get('X-Requested-With') === 'fetch') {
    return res.json({ ok: true, message, cartCount });
  }
  req.session.cartNotice = message;
  res.redirect('/');
});

async function cartDetails(cart) {
  const ids = Object.keys(cart).filter(id => mongoose.isValidObjectId(id));
  const products = await Product.find({ _id: { $in: ids } });
  const items = products.map(p => ({ product: p, quantity: Math.min(cart[p.id], p.stock) })).filter(i => i.quantity > 0);
  return { items, total: items.reduce((sum, i) => sum + i.quantity * i.product.price, 0) };
}

router.get('/cart', async (req, res) => {
  const detail = await cartDetails(req.session.cart || {});
  res.render('shop/cart', { ...detail, error: null });
});

router.post('/cart/remove/:id', (req, res) => {
  if (req.session.cart) delete req.session.cart[req.params.id];
  res.redirect('/cart');
});

router.post('/checkout', async (req, res) => {
  if (!req.session.customer) return res.redirect('/login?next=%2Fcart');
  const customerName = req.session.customer.name;
  const phone = req.session.customer.phone;
  const shippingAddress = String(req.body.shippingAddress || '').trim();
  const { items, total } = await cartDetails(req.session.cart || {});
  if (!customerName || !phone || !shippingAddress || shippingAddress.length > 500 || items.length === 0) {
    return res.status(400).render('shop/cart', { items, total, error: 'กรุณากรอกที่อยู่จัดส่งและตรวจสอบสินค้าในตะกร้า' });
  }
  const paymentMethod = req.body.paymentMethod === 'cod' ? 'cod' : 'transfer';
  let qrDataUrl = null;
  if (paymentMethod === 'transfer') {
    const promptPayId = getPromptPayId();
    if (!promptPayId) {
      return res.status(503).render('shop/cart', { items, total, error: 'ร้านยังไม่ได้ตั้งค่า PromptPay กรุณาติดต่อร้าน' });
    }
    try {
      const payload = generatePromptPayPayload(promptPayId, { amount: Number(total.toFixed(2)) });
      qrDataUrl = await QRCode.toDataURL(payload, { width: 300, margin: 2, errorCorrectionLevel: 'M' });
    } catch (err) {
      console.error('PromptPay QR generation failed:', err.message);
      return res.status(500).render('shop/cart', { items, total, error: 'สร้าง QR ไม่สำเร็จ กรุณาตรวจสอบการตั้งค่า PromptPay ของร้าน' });
    }
  }
  await User.updateOne({ _id: req.session.customer.id }, { $set: { address: shippingAddress } });
  req.session.customer.address = shippingAddress;

  const orderNumber = await Order.generateOrderNumber(items[0]?.product?.category);
  const order = await Order.create({
    orderNumber,
    user: req.session.customer.id,
    customerName, phone, shippingAddress, total: Number(total.toFixed(2)),
    paymentMethod,
    items: items.map(i => ({ product: i.product.id, name: i.product.name, quantity: i.quantity, unitPrice: i.product.price }))
  });
  req.session.cart = {};
  notifyNewOrder(order).catch(err => console.error('Email notify failed:', err.message));
  res.render('shop/success', { order, qrDataUrl });
});

module.exports = router;