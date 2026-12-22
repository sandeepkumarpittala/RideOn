import mongoose, {
  Schema,
  type Types,
} from 'mongoose';

export const ADMIN_ACTIONS = [
  'user.status_changed',
  'report.status_changed',
  'review.visibility_changed',
] as const;

export type AdminAction =
  typeof ADMIN_ACTIONS[number];

export interface IAdminAudit {
  actor: Types.ObjectId;

  action: AdminAction;

  targetType: 'user' | 'report' | 'review';

  targetId: Types.ObjectId;

  previousValue: string;

  newValue: string;

  reason: string;

  createdAt: Date;
}

const adminAuditSchema = new Schema<IAdminAudit>(
  {
    actor: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },

    action: {
      type: String,
      enum: ADMIN_ACTIONS,
      required: true,
      immutable: true,
    },

    targetType: {
      type: String,
      enum: ['user', 'report', 'review'],
      required: true,
      immutable: true,
    },

    targetId: {
      type: Schema.Types.ObjectId,
      required: true,
      immutable: true,
    },

    previousValue: {
      type: String,
      required: true,
      maxlength: 100,
      immutable: true,
    },

    newValue: {
      type: String,
      required: true,
      maxlength: 100,
      immutable: true,
    },

    reason: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 1000,
      immutable: true,
    },
  },
  {
    timestamps: {
      createdAt: true,
      updatedAt: false,
    },

    versionKey: false,
  },
);

adminAuditSchema.index(
  {
    createdAt: -1,
    _id: -1,
  },
  {
    name: 'admin_audit_history',
  },
);

adminAuditSchema.index(
  {
    targetType: 1,
    targetId: 1,
    createdAt: -1,
  },
  {
    name: 'admin_audit_target_history',
  },
);

adminAuditSchema.index(
  {
    actor: 1,
    createdAt: -1,
  },
  {
    name: 'admin_actor_history',
  },
);

const AdminAudit = mongoose.model<IAdminAudit>(
  'AdminAudit',
  adminAuditSchema,
);

export default AdminAudit;
