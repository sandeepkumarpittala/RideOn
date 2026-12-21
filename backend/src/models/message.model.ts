import mongoose, {
  Schema,
  type Types,
} from 'mongoose';

export interface IMessage {
  booking: Types.ObjectId;
  sender: Types.ObjectId;
  recipient: Types.ObjectId;
  content: string;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const messageSchema = new Schema<IMessage>(
  {
    booking: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      immutable: true,
    },

    sender: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },

    recipient: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },

    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 1000,
      immutable: true,
    },

    readAt: {
      type: Date,
      default: undefined,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// Prevent users from messaging themselves.
messageSchema.pre('validate', function () {
  if (
    this.sender &&
    this.recipient &&
    this.sender.equals(this.recipient)
  ) {
    this.invalidate(
      'recipient',
      'Sender and recipient must be different',
    );
  }
});

// Efficient booking conversation history.
messageSchema.index(
  {
    booking: 1,
    createdAt: -1,
    _id: -1,
  },
  {
    name: 'booking_message_history',
  },
);

// Efficient unread message queries.
messageSchema.index(
  {
    recipient: 1,
    booking: 1,
    readAt: 1,
  },
  {
    name: 'recipient_unread_messages',
  },
);

const Message = mongoose.model<IMessage>(
  'Message',
  messageSchema,
);

export default Message;
