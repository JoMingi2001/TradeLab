import mongoose, { Document, Model, Schema, Types } from "mongoose";

export enum EnrollmentStatus {
  ACTIVE = "ACTIVE",
  COMPLETED = "COMPLETED",
  DROPPED = "DROPPED",
}

export interface ILessonProgress {
  lessonId: Types.ObjectId;
  watchedSeconds: number;
  durationSeconds: number;
  completed: boolean;
}

export interface IEnrollment extends Document {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  course: Types.ObjectId;
  status: EnrollmentStatus;
  progressPercent: number;
  completedLessons: Types.ObjectId[];
  lessonProgress: ILessonProgress[];
  enrolledAt: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const enrollmentSchema = new Schema<IEnrollment>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    course: {
      type: Schema.Types.ObjectId,
      ref: "Course",
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: Object.values(EnrollmentStatus),
      default: EnrollmentStatus.ACTIVE,
    },
    progressPercent: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    completedLessons: [
      {
        type: Schema.Types.ObjectId,
        ref: "Lesson",
      },
    ],
    lessonProgress: [
      {
        lessonId: {
          type: Schema.Types.ObjectId,
          ref: "Lesson",
          required: true,
        },
        watchedSeconds: {
          type: Number,
          default: 0,
          min: 0,
        },
        durationSeconds: {
          type: Number,
          default: 0,
          min: 0,
        },
        completed: {
          type: Boolean,
          default: false,
        },
      },
    ],
    enrolledAt: {
      type: Date,
      default: Date.now,
    },
    completedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

enrollmentSchema.index({ user: 1, course: 1 }, { unique: true });

export const Enrollment: Model<IEnrollment> =
  mongoose.models.Enrollment ||
  mongoose.model<IEnrollment>("Enrollment", enrollmentSchema);