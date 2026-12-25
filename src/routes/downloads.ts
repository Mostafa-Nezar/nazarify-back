import { Router } from "express";
import { getDownloadCount, recordDownload } from "../controllers/downloads";

const router = Router();

router.get("/", getDownloadCount);
router.post("/", recordDownload);

export default router;
