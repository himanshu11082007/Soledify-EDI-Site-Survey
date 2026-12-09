const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const uploadDir = path.join(__dirname, "..", "uploads");

if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const extension = path.extname(file.originalname).toLowerCase();
        cb(null, `${crypto.randomUUID()}${extension}`);
    }
});

const allowedTypes = {
    "image/jpeg": "photo",
    "image/png": "photo",
    "image/webp": "photo",
    "video/mp4": "video",
    "video/webm": "video",
    "application/pdf": "document"
};

const fileFilter = (req, file, cb) => {
    if (allowedTypes[file.mimetype]) {
        return cb(null, true);
    }
    const err = new Error(
        "Only JPG, PNG, WEBP images, MP4/WEBM videos and PDF documents are allowed"
    );
    err.statusCode = 400;
    cb(err);
};

const MAX_PHOTO_OR_DOC_BYTES = 25 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: MAX_VIDEO_BYTES,
        files: 5
    }
});

function validateFileCategoryLimits(req, res, next) {
    const files = req.files || [];
    for (const file of files) {
        const isVideo = file.mimetype.startsWith("video/");
        const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_PHOTO_OR_DOC_BYTES;
        if (file.size > maxBytes) {
            for (const f of files) {
                fs.unlink(f.path, () => {});
            }
            return res.status(400).json({
                success: false,
                code: "FILE_TOO_LARGE",
                message: `${file.originalname} exceeds the ${isVideo ? 100 : 25} MB limit for ${isVideo ? "videos" : "photos and documents"}`
            });
        }
    }
    next();
}

module.exports = {
    upload,
    validateFileCategoryLimits,
    allowedTypes
};
