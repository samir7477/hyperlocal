const maximumImageBytes = 100 * 1024;
const allowedTypes = new Set(["image/jpeg", "image/png"]);

function canvasBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("This image could not be compressed."))),
      "image/jpeg",
      quality
    );
  });
}

export async function compressImage(file) {
  if (!allowedTypes.has(file.type)) {
    throw new Error("Choose a JPG, JPEG, or PNG image.");
  }

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This image could not be opened. Please choose another file.");
  }

  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image compression is not available in this browser.");

    let width = bitmap.width;
    let height = bitmap.height;
    const longestSide = Math.max(width, height);
    if (longestSide > 1600) {
      const scale = 1600 / longestSide;
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }

    for (let scalePass = 0; scalePass < 6; scalePass += 1) {
      canvas.width = width;
      canvas.height = height;
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      context.drawImage(bitmap, 0, 0, width, height);

      for (let quality = 0.88; quality >= 0.4; quality -= 0.08) {
        const blob = await canvasBlob(canvas, quality);
        if (blob.size <= maximumImageBytes) {
          const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
          return new File([blob], `${baseName}.jpg`, {
            type: "image/jpeg",
            lastModified: Date.now(),
          });
        }
      }

      width = Math.round(width * 0.78);
      height = Math.round(height * 0.78);
    }
    throw new Error("This photo could not be reduced below 100 KB. Try a smaller image.");
  } finally {
    bitmap.close();
  }
}
