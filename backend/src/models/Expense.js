import mongoose from 'mongoose';

const splitSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  amountPaise: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
}, { _id: false });

const expenseSchema = new mongoose.Schema({
  group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  amountPaise: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  category: { type: String, required: true, enum: ['Food', 'Groceries', 'Rent', 'Utilities', 'Transport', 'Shopping', 'Entertainment', 'Other'] },
  paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  participants: {
    type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }],
    validate: (ids) => ids.length > 0 && new Set(ids.map(String)).size === ids.length,
  },
  splits: { type: [splitSchema], required: true, validate: (splits) => splits.length > 0 && splits.every((split) => Number.isSafeInteger(split.amountPaise) && split.amountPaise > 0) },
  expenseDate: { type: Date, required: true, validate: (date) => date instanceof Date && !Number.isNaN(date.valueOf()) },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

expenseSchema.index({ group: 1, expenseDate: -1, _id: -1 });
expenseSchema.pre('validate', function checkSplitTotal(next) {
  const splitTotal = this.splits.reduce((sum, split) => sum + split.amountPaise, 0);
  const splitUsers = new Set(this.splits.map((split) => String(split.user)));
  const participantUsers = new Set(this.participants.map(String));
  if (splitTotal !== this.amountPaise || splitUsers.size !== this.participants.length || [...participantUsers].some((id) => !splitUsers.has(id))) {
    this.invalidate('splits', 'Calculated shares must cover every participant and add up to the expense total.');
  }
  next();
});

export default mongoose.model('Expense', expenseSchema);
