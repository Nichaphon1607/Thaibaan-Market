const nodemailer = require('nodemailer');

const mailer = process.env.MAIL_USER && process.env.MAIL_PASS
  ? nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS }
    })
  : null;

async function notifyNewOrder(order) {
  if (!mailer || !process.env.MAIL_TO) return;

  const orderNo = order.orderNumber || order.id;
  const totalText = Number(order.total).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const payText = order.paymentMethod === 'cod' ? 'เก็บเงินปลายทาง (COD)' : 'โอนเงิน / PromptPay';
  const itemsHtml = order.items
    .map(i => `<li>${i.name} × ${i.quantity} = ฿${(i.unitPrice * i.quantity).toLocaleString('th-TH')}</li>`)
    .join('');

  await mailer.sendMail({
    from: `"Thaibaan Market" <${process.env.MAIL_USER}>`,
    to: process.env.MAIL_TO,
    subject: `🛎️ ออเดอร์ใหม่ #${orderNo} ฿${totalText} - ${order.customerName}`,
    html: `
      <h2>มีออเดอร์ใหม่เข้าแล้ว! (Thaibaan Market)</h2>
      <p><strong>เลขออเดอร์:</strong> ${orderNo}</p>
      <p><strong>ลูกค้า:</strong> ${order.customerName} (${order.phone})</p>
      <p><strong>ที่อยู่จัดส่ง:</strong> ${order.shippingAddress}</p>
      <p><strong>วิธีชำระเงิน:</strong> ${payText}</p>
      <ul>${itemsHtml}</ul>
      <p><strong>ยอดรวม: ฿${totalText}</strong></p>
    `
  });
}

async function notifyCancelOrder(order) {
  if (!mailer || !process.env.MAIL_TO) return;

  const orderNo = order.orderNumber || order.id;
  const totalText = Number(order.total).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const itemsHtml = order.items
    .map(i => `<li>${i.name} × ${i.quantity} = ฿${(i.unitPrice * i.quantity).toLocaleString('th-TH')}</li>`)
    .join('');

  await mailer.sendMail({
    from: `"Thaibaan Market" <${process.env.MAIL_USER}>`,
    to: process.env.MAIL_TO,
    subject: `❌ ลูกค้ายกเลิกออเดอร์ #${orderNo} - ${order.customerName}`,
    html: `
      <h2 style="color:#dc2626;">ลูกค้ายกเลิกคำสั่งซื้อ</h2>
      <p><strong>เลขออเดอร์:</strong> ${orderNo}</p>
      <p><strong>ลูกค้า:</strong> ${order.customerName} (${order.phone})</p>
      <ul>${itemsHtml}</ul>
      <p><strong>ยอดรวม: ฿${totalText}</strong></p>
    `
  });
}

module.exports = { notifyNewOrder, notifyCancelOrder };