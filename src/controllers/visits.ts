import { Request, Response } from "express";
import VisitCounter from "../models/visit-counter";

const COUNTER_ID = "website-visits";
const BASELINE = 1038;

export const recordVisit = async (_req: Request, res: Response) => {
  try {
    const counter = await VisitCounter.findOneAndUpdate(
      { _id: COUNTER_ID },
      { $inc: { recordedVisits: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: false },
    );

    if (!counter) throw new Error("Visit counter could not be updated");
    return res.status(200).json({
      count: BASELINE + counter.recordedVisits - 1,
    });
  } catch (error) {
    console.error("Record website visit error:", error);
    return res.status(500).json({ message: "Unable to record website visit" });
  }
};
