import { Request, Response } from "express";
import { Types } from "mongoose";
import Booking from "../models/booking";
import Service from "../models/service";
import Offer from "../models/offers";
import { sendAdminWhatsApp } from "../utils/whatsappService";

const releaseOfferUsage = async (offerId: Types.ObjectId | undefined) => {
    if (!offerId) return;
    await Offer.updateOne(
        { _id: offerId, usageCount: { $gt: 0 } },
        { $inc: { usageCount: -1 } },
    );
};

export const createBooking = async (req: Request, res: Response) => {
    try {
        const { service, title, message, contact, offerId } = req.body;
        if (!service || !title || !message) return res.status(400).json({ message: "Service, title and message are required" });
        if (!contact?.name || !contact?.email || !String(contact?.phone ?? "").trim()) {
            return res.status(400).json({ message: "Name, email and phone are required" });
        }
        const serviceExists = await Service.exists({ _id: service, isActive: true });

        if (!serviceExists) return res.status(404).json({ message: "Service not found" });
        const existingRequest = await Booking.findOne({ user: req.user!.sub, service, status: { $in: ["pending", "reviewing", "accepted", "in_progress"] } });
        if (existingRequest) return res.status(409).json({ message: "You already have an active request for this service" });

        let claimedOfferId: Types.ObjectId | undefined;
        if (offerId !== undefined) {
            if (typeof offerId !== "string" || !Types.ObjectId.isValid(offerId)) {
                return res.status(400).json({ message: "Invalid offer" });
            }

            const claimedOffer = await Offer.findOneAndUpdate(
                {
                    _id: offerId,
                    service,
                    isActive: true,
                    startAt: { $lte: new Date() },
                    endAt: { $gte: new Date() },
                    $or: [
                        { usageLimit: { $exists: false } },
                        { usageLimit: null },
                        { $expr: { $lt: ["$usageCount", "$usageLimit"] } },
                    ],
                },
                { $inc: { usageCount: 1 } },
                { new: true },
            );
            if (!claimedOffer) {
                return res.status(409).json({ message: "This offer is inactive, expired, or sold out" });
            }
            claimedOfferId = claimedOffer._id;
        }

        let booking;
        try {
            booking = await Booking.create({
                ...req.body,
                offer: claimedOfferId,
                user: req.user!.sub,
                contact: { ...contact, name: contact.name, email: contact.email, phone: contact.phone.trim() },
            });
        } catch (error) {
            if (claimedOfferId) {
                await Offer.updateOne({ _id: claimedOfferId }, { $inc: { usageCount: -1 } });
            }
            throw error;
        }

        const whatsappMessage = `New Booking Request!\nService ID: ${service}\nTitle: ${title}\nName: ${contact?.name}\nEmail: ${contact?.email}\nMessage: ${message}`;
        await sendAdminWhatsApp(whatsappMessage).catch((error) => console.error("Admin WhatsApp notification error:", error));
        return res.status(201).json({ message: "Service request submitted successfully", booking });
    } catch (error) {
        console.error("Create service request error:", error);
        return res.status(500).json({ message: "server error" });
    }
};

export const updateBooking = async (req: Request, res: Response) => {
    try {
        const existingBooking = await Booking.findOne({
            _id: req.params.id,
            ...(req.user!.role !== "admin" && { user: req.user!.sub }),
        });
        if (!existingBooking) return res.status(404).json({ message: "Service request not found" });

        const booking = await Booking.findOneAndUpdate(
            { _id: req.params.id, ...(req.user!.role !== "admin" && { user: req.user!.sub }) },
            req.body,
            { new: true, returnDocument: "after", runValidators: true }
        );
        if (!booking) return res.status(404).json({ message: "Service request not found" });

        if (
            ["cancelled", "rejected"].includes(booking.status) &&
            !["cancelled", "rejected"].includes(existingBooking.status)
        ) {
            await releaseOfferUsage(existingBooking.offer);
        }

        return res.status(200).json({ message: "Service request updated successfully", booking });
    } catch (error) {
        console.error("Update service request error:", error);
        return res.status(500).json({ message: "server error" });
    }
};

export const cancelBooking = async (req: Request, res: Response) => {
    try {
        const booking = await Booking.findOne({ _id: req.params.id, ...(req.user!.role !== "admin" && { user: req.user!.sub }) });
        if (!booking) return res.status(404).json({ message: "Service request not found" });

        if (booking.status === "cancelled") {
            return res.status(400).json({ message: "This request is already cancelled" });
        }

        const isAdmin = req.user!.role === "admin";
        const cancellableStatuses = isAdmin
            ? ["pending", "reviewing", "accepted", "in_progress"]
            : ["pending", "reviewing", "accepted"];

        if (!cancellableStatuses.includes(booking.status)) {
            return res.status(400).json({ message: "This request cannot be cancelled" });
        }

        const offerId = ["cancelled", "rejected"].includes(booking.status) ? undefined : booking.offer;
        booking.status = "cancelled";
        booking.cancelledAt = new Date();

        await booking.save();
        await releaseOfferUsage(offerId);

        return res.status(200).json({ booking, message: "Service request cancelled successfully" });
    } catch (error) {
        console.error("Cancel service request error:", error);
        return res.status(500).json({ message: "server error" });
    }
};

export const deleteBooking = async (req: Request, res: Response) => {
    try {
        const booking = await Booking.findOneAndDelete({ _id: req.params.id, ...(req.user!.role !== "admin" && { user: req.user!.sub }), });
        if (!booking) return res.status(404).json({ message: "Service request not found" });
        if (!["cancelled", "rejected"].includes(booking.status)) {
            await releaseOfferUsage(booking.offer);
        }
        return res.status(200).json({ message: "Service request deleted successfully" });
    } catch (error) {
        console.error("Delete service request error:", error);
        return res.status(500).json({ message: "server error" });
    }
};

export const getUserBookings = async (req: Request, res: Response) => {
    try {
        const bookings = await Booking.find({ user: req.user!.sub }).populate("service").sort({ createdAt: -1 });
        return res.status(200).json({ bookings });
    } catch (error) {
        console.error("Get user bookings error:", error);
        return res.status(500).json({ message: "server error" });
    }
};

export const getAdminBookings = async (req: Request, res: Response) => {
    try {
        const bookings = await Booking.find().populate("user service").sort({ createdAt: -1 });
        return res.status(200).json({ bookings });
    } catch (error) {
        console.error("Get admin bookings error:", error);
        return res.status(500).json({ message: "server error" });
    }
};
