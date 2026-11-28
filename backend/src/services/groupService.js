import mongoose from 'mongoose';
import Group from '../models/Group.js';
import User from '../models/User.js';
import Expense from '../models/Expense.js';
import Settlement from '../models/Settlement.js';

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export function validateGroupId(id) {
  if (!mongoose.isValidObjectId(id)) throw httpError(400, 'Group ID is invalid.');
}

export async function requireMember(groupId, userId) {
  validateGroupId(groupId);
  const group = await Group.findOne({ _id: groupId, members: userId, archivedAt: null })
    .populate('owner', 'name email')
    .populate('members', 'name email');
  if (!group) throw httpError(404, 'Group was not found.');
  return group;
}

export function requireOwner(group, userId) {
  if (String(group.owner._id || group.owner) !== String(userId)) {
    throw httpError(403, 'Only the group owner can perform this action.');
  }
}

export function serializeGroup(group) {
  return {
    id: String(group._id),
    name: group.name,
    owner: { id: String(group.owner._id || group.owner), name: group.owner.name, email: group.owner.email },
    members: group.members.map((member) => ({ id: String(member._id || member), name: member.name, email: member.email })),
    createdAt: group.createdAt,
    updatedAt: group.updatedAt,
  };
}

export async function createGroup(ownerId, name) {
  const group = await Group.create({ name, owner: ownerId, members: [ownerId] });
  return requireMember(group.id, ownerId);
}

export async function listGroups(userId) {
  return Group.find({ members: userId, archivedAt: null })
    .sort({ updatedAt: -1 })
    .populate('owner', 'name email')
    .populate('members', 'name email');
}

export async function addRegisteredMember(group, email) {
  const user = await User.findOne({ email }).select('_id name email');
  if (!user) throw httpError(404, 'No registered user was found with that email.');
  if (group.members.some((member) => String(member._id || member) === String(user._id))) {
    throw httpError(409, 'That user is already a member of this group.');
  }
  group.members.push(user._id);
  await group.save();
  return requireMember(group.id, group.owner._id || group.owner);
}

export async function removeMember(group, userId) {
  if (!mongoose.isValidObjectId(userId)) throw httpError(400, 'Member ID is invalid.');
  const isMember = group.members.some((member) => String(member._id || member) === String(userId));
  if (!isMember) throw httpError(404, 'Member was not found in this group.');
  if (String(group.owner._id || group.owner) === String(userId)) {
    throw httpError(409, 'Transfer ownership before removing the owner from this group.');
  }
  const [hasExpenseHistory, hasSettlementHistory] = await Promise.all([
    Expense.exists({ group: group._id, $or: [{ paidBy: userId }, { participants: userId }] }),
    Settlement.exists({ group: group._id, $or: [{ from: userId }, { to: userId }] }),
  ]);
  if (hasExpenseHistory || hasSettlementHistory) {
    throw httpError(409, 'This member has financial history in the group and cannot be removed without orphaning ledger records.');
  }
  group.members = group.members.filter((member) => String(member._id || member) !== String(userId));
  await group.save();
  return requireMember(group.id, group.owner._id || group.owner);
}

export async function transferOwnership(group, userId) {
  if (!mongoose.isValidObjectId(userId)) throw httpError(400, 'Member ID is invalid.');
  const isMember = group.members.some((member) => String(member._id || member) === String(userId));
  if (!isMember) throw httpError(400, 'Ownership can only be transferred to an existing group member.');
  group.owner = userId;
  await group.save();
  return requireMember(group.id, userId);
}
