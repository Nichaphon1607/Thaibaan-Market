const mongoose = require('mongoose');
const userSchema = new mongoose.Schema({
  name: { type: String, trim: true, maxlength: 100 },
  address: { type: String, trim: true, maxlength: 500, default: '' },
  phone: { type: String, unique: true, sparse: true, match: /^0\d{9}$/ },
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['admin', 'customer'], default: 'customer' }
});
module.exports = mongoose.model('User', userSchema);
