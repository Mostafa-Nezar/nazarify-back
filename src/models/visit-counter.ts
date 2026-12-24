import mongoose, { Document, Schema } from "mongoose";

export interface IVisitCounter extends Document<string> {
  recordedVisits: number;
}

const visitCounterSchema = new Schema<IVisitCounter>(
  {
    _id: { type: String, required: true },
    recordedVisits: { type: Number, required: true, min: 1 },
  },
  { versionKey: false },
);

export default mongoose.model<IVisitCounter>("visit_counter", visitCounterSchema);
