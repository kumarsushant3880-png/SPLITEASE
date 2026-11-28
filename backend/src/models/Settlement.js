import mongoose from 'mongoose';
const settlementSchema = new mongoose.Schema({
  group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
  from: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  to: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  amountPaise: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  note: { type: String, trim: true, maxlength: 240, default: '' },
  idempotencyKey: { type: String, required: true },
  paidAt: { type: Date, required: true, default: Date.now },
}, { timestamps: true });
settlementSchema.index({ group: 1, createdAt: -1 });
settlementSchema.index({ group: 1, idempotencyKey: 1 }, { unique: true });
settlementSchema.pre('validate', function validateParties(next) {
  if (String(this.from) === String(this.to)) this.invalidate('to', 'Payer and receiver must be different members.');
  next();
});
export default mongoose.model('Settlement', settlementSchema);
