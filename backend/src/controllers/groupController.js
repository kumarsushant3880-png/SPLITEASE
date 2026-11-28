import Group from '../models/Group.js';
import {
  addRegisteredMember,
  createGroup,
  listGroups,
  removeMember,
  requireMember,
  requireOwner,
  serializeGroup,
  transferOwnership,
  validateGroupId,
} from '../services/groupService.js';

export async function create(request, response, next) {
  try {
    const group = await createGroup(request.user.id, request.validatedBody.name);
    return response.status(201).json({ group: serializeGroup(group) });
  } catch (error) { return next(error); }
}

export async function list(request, response, next) {
  try {
    const groups = await listGroups(request.user.id);
    return response.json({ groups: groups.map(serializeGroup) });
  } catch (error) { return next(error); }
}

export async function details(request, response, next) {
  try {
    const group = await requireMember(request.params.groupId, request.user.id);
    return response.json({ group: serializeGroup(group) });
  } catch (error) { return next(error); }
}

export async function rename(request, response, next) {
  try {
    const group = await requireMember(request.params.groupId, request.user.id);
    requireOwner(group, request.user.id);
    group.name = request.validatedBody.name;
    await group.save();
    return response.json({ group: serializeGroup(await requireMember(group.id, request.user.id)) });
  } catch (error) { return next(error); }
}

export async function addMember(request, response, next) {
  try {
    const group = await requireMember(request.params.groupId, request.user.id);
    requireOwner(group, request.user.id);
    const updated = await addRegisteredMember(group, request.validatedBody.email);
    return response.status(201).json({ group: serializeGroup(updated) });
  } catch (error) { return next(error); }
}

export async function deleteMember(request, response, next) {
  try {
    const group = await requireMember(request.params.groupId, request.user.id);
    requireOwner(group, request.user.id);
    const updated = await removeMember(group, request.params.userId);
    return response.json({ group: serializeGroup(updated) });
  } catch (error) { return next(error); }
}

export async function changeOwner(request, response, next) {
  try {
    const group = await requireMember(request.params.groupId, request.user.id);
    requireOwner(group, request.user.id);
    const updated = await transferOwnership(group, request.validatedBody.userId);
    return response.json({ group: serializeGroup(updated) });
  } catch (error) { return next(error); }
}
