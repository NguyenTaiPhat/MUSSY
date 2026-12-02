function tlv(id: string, value: string): string {
  const len = value.length.toString().padStart(2, "0");
  return `${id}${len}${value}`;
}

function crc16CcittFalse(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export interface VietQrParams {
  bankBin: string;
  accountNumber: string;
  amount?: number;
  description?: string;
}

/**
 * Generates a standard NAPAS VietQR EMVCo payload (scannable by all Vietnamese banking apps).
 */
export function buildVietQrPayload({
  bankBin,
  accountNumber,
  amount,
  description,
}: VietQrParams): string {
  const isDynamic = typeof amount === "number" && amount > 0;
  const beneficiary = tlv("00", bankBin) + tlv("01", accountNumber);
  const merchantAccount =
    tlv("00", "A000000727") + tlv("01", beneficiary) + tlv("02", "QRIBFTTA");

  let body =
    tlv("00", "01") +
    tlv("01", isDynamic ? "12" : "11") +
    tlv("38", merchantAccount) +
    tlv("53", "704");

  if (isDynamic) {
    body += tlv("54", String(Math.round(amount)));
  }

  body += tlv("58", "VN");

  if (description && description.trim()) {
    const cleanDesc = description
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .replace(/[^A-Za-z0-9 ]/g, "")
      .trim()
      .slice(0, 50);
    if (cleanDesc) {
      body += tlv("62", tlv("08", cleanDesc));
    }
  }

  const withoutCrc = `${body}6304`;
  return `${withoutCrc}${crc16CcittFalse(withoutCrc)}`;
}
