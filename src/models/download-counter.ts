import mongoose, { Document, Schema } from "mongoose";

export interface IDownloadCounter extends Document<string> {
  recordedDownloads: number;
}

const downloadCounterSchema = new Schema<IDownloadCounter>(
  {
    _id: { type: String, required: true },
    recordedDownloads: { type: Number, required: true, min: 0 },
  },
  { versionKey: false },
);

export default mongoose.model<IDownloadCounter>("download_counter", downloadCounterSchema);
