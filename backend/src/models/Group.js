import mongoose from 'mongoose';

const groupSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Group name is required.'],
    trim: true,
    minlength: [2, 'Group name must be at least 2 characters.'],
    maxlength: [80, 'Group name must be 80 characters or fewer.'],
  },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, select: false },
  members: {
    type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }],
    validate: [
      (members) => members.length > 0 && new Set(members.map(String)).size === members.length,
      'Group members must be unique and include at least one member.',
    ],
  },
  archivedAt: { type: Date, default: null },
  ledgerVersion: { type: Number, default: 0, select: false },
}, { timestamps: true });

groupSchema.index({ members: 1, archivedAt: 1 });

export default mongoose.model('Group', groupSchema);
