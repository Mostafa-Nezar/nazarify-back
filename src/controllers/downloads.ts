import { Request, Response } from "express";
import DownloadCounter from "../models/download-counter";

const COUNTER_ID = "app-downloads";
const BASELINE = 1027;

export const getDownloadCount = async (_req: Request, res: Response) => {
  try {
    const counter = await DownloadCounter.findById(COUNTER_ID).select("recordedDownloads").lean();
    return res.status(200).json({
      count: BASELINE + (counter?.recordedDownloads ?? 0),
    });
  } catch (error) {
    console.error("Get app download count error:", error);
    return res.status(500).json({ message: "Unable to get app download count" });
  }
};

export const recordDownload = async (_req: Request, res: Response) => {
  try {
    const counter = await DownloadCounter.findOneAndUpdate(
      { _id: COUNTER_ID },
      { $inc: { recordedDownloads: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: false },
    );

    if (!counter) throw new Error("App download counter could not be updated");
    return res.status(200).json({
      count: BASELINE + counter.recordedDownloads,
    });
  } catch (error) {
    console.error("Record app download error:", error);
    return res.status(500).json({ message: "Unable to record app download" });
  }
};
