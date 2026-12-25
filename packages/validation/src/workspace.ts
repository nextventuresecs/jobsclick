import { z } from 'zod';

export const workspaceSlug = z.string().regex(/^[a-zA-Z0-9_-]{1,180}$/);
export const workspaceThread = z.string().uuid();
export const workspaceReplies = [
  'available',
  'reschedule',
  'details',
  'thanks',
  'decline',
] as const;
export const workspaceReply = z.object({ reply: z.enum(workspaceReplies) }).strict();
export const workspaceText = z.object({ text: z.string().trim().min(1).max(1000) }).strict();
export const workspaceRead = z.object({ key: z.string().min(1).max(160) }).strict();
export type WorkspaceMessage = {
  id: string;
  sentAt: string;
  mine: boolean;
  text: string | null;
  reply: string | null;
};
export type WorkspaceConversation = {
  id: string;
  kind: 'application' | 'campus';
  title: string;
  status: string;
  updatedAt: string;
  messages: WorkspaceMessage[];
};
export type WorkspaceNotice = {
  key: string;
  kind: 'application' | 'campus' | 'message' | 'inquiry';
  title: string;
  status: string;
  time: string;
  thread: string | null;
  read: boolean;
};
export type WorkspaceInbox = { threads: WorkspaceConversation[]; notifications: WorkspaceNotice[] };
