const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 }
});
const Counter = mongoose.models.Counter || mongoose.model('Counter', counterSchema);

const orderSchema = new mongoose.Schema({
  orderNumber: { type: String, unique: true, sparse: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  customerName: { type: String, required: true },
  phone: { type: String, required: true },
  shippingAddress: { type: String, required: true, maxlength: 500 },
  items: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: String,
    quantity: Number,
    unitPrice: Number
  }],
  total: { type: Number, required: true },
  paymentMethod: { type: String, enum: ['transfer', 'cod'], default: 'transfer' },
  paymentStatus: { type: String, enum: ['unpaid', 'paid'], default: 'unpaid' },
  orderStatus: { type: String, enum: ['new', 'confirming', 'confirmed', 'preparing', 'completed', 'cancelled'], default: 'new' },
  stockDeducted: { type: Boolean, default: false },
  paymentConfirmedAt: { type: Date, default: null },
  paymentConfirmedBy: { type: String, default: '' }
}, { timestamps: true });

orderSchema.statics.generateOrderNumber = async function (category) {
  const prefixMap = {
    'น้ำ&น้ำปั่น': 'F',
    'ข้าวจานเดียว&ก๋วยเตี๋ยว': 'M',
    'อาหารแช่แข็ง': 'Z'
  };
  const prefix = prefixMap[category] || 'O';
  const counter = await Counter.findByIdAndUpdate(
    prefix,
    { $inc: { seq: 1 } },
    { upsert: true, new: true }
  );
  return `${prefix}${String(counter.seq).padStart(5, '0')}`;
};

module.exports = mongoose.model('Order', orderSchema);