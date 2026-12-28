"use client";

import * as React from "react";
import { CreditCard as CreditCardIcon } from "lucide-react";
import { getBankPreset } from "@/lib/card-brands";

interface BankLogoProps {
  bankCode?: string | null;
  className?: string;
}

export function BankLogo({ bankCode, className = "h-7 w-7" }: BankLogoProps) {
  const code = (bankCode || "other").toLowerCase();

  switch (code) {
    case "nubank":
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-label="Nubank">
          <rect width="40" height="40" rx="10" fill="#820AD1" />
          <path
            d="M10 27V15.5C10 13.2 11.7 11.5 14 11.5C16.3 11.5 18 13.2 18 15.5V27M18 15.5C18 13.2 19.8 11.5 22 11.5C24.2 11.5 26 13.2 26 15.5V27"
            stroke="white"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M29.5 12V22.5C29.5 25 27.8 27 25.5 27"
            stroke="white"
            strokeWidth="2.6"
            strokeLinecap="round"
            opacity="0.7"
          />
        </svg>
      );
    case "picpay":
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-label="PicPay">
          <rect width="40" height="40" rx="10" fill="#11C76F" />
          <rect x="9" y="12" width="12" height="16" rx="3" stroke="white" strokeWidth="2.6" />
          <path d="M13 18H17M13 22H15.5" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="27.5" cy="15.5" r="3.5" fill="white" />
          <path d="M24.5 27V21.5H30.5V27" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "itau":
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-label="Itaú">
          <rect width="40" height="40" rx="10" fill="#EC7000" />
          <rect x="6" y="6" width="28" height="28" rx="6" fill="#003399" />
          <text
            x="20"
            y="24"
            textAnchor="middle"
            fill="#FFE600"
            fontSize="11.5"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            Itaú
          </text>
        </svg>
      );
    case "santander":
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-label="Santander">
          <rect width="40" height="40" rx="10" fill="#EC0000" />
          <path
            d="M20 9C20 13 24 14.5 24 18.5C24 21 22 22.5 20 22.5C18 22.5 16 21 16 18.5C16 14.5 20 13 20 9Z"
            fill="white"
          />
          <path
            d="M11 26.5C11 24 15 22.5 20 22.5C25 22.5 29 24 29 26.5C29 29 25 30.5 20 30.5C15 30.5 11 29 11 26.5Z"
            fill="white"
          />
        </svg>
      );
    case "bradesco":
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-label="Bradesco">
          <rect width="40" height="40" rx="10" fill="#CC092F" />
          <path
            d="M11 27C11 19.5 15.5 14 20 14C24.5 14 29 19.5 29 27"
            stroke="white"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M16.5 27V21M23.5 27V21"
            stroke="white"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case "next":
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-label="Next">
          <rect width="40" height="40" rx="10" fill="#0D1F14" />
          <rect x="2" y="2" width="36" height="36" rx="8" stroke="#00E654" strokeWidth="2" />
          <text
            x="20"
            y="24"
            textAnchor="middle"
            fill="#00E654"
            fontSize="11.5"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            next
          </text>
        </svg>
      );
    case "pagbank":
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-label="PagBank">
          <rect width="40" height="40" rx="10" fill="#00A868" />
          <circle cx="17" cy="20" r="8" fill="#FFE600" />
          <circle cx="24" cy="20" r="7" fill="#005CA9" opacity="0.9" />
          <path d="M19 16L25 20L19 24V16Z" fill="white" />
        </svg>
      );
    case "caixa":
      return (
        <svg viewBox="0 0 40 40" className={className} fill="none" aria-label="Caixa">
          <rect width="40" height="40" rx="10" fill="#005CA9" />
          <path d="M11 13L20 20L11 27H16.5L22.5 20L16.5 13H11Z" fill="white" />
          <path d="M29 13L20 20L29 27H23.5L17.5 20L23.5 13H29Z" fill="#F39200" />
        </svg>
      );
    default: {
      const preset = getBankPreset(code);
      return (
        <div
          className={`${className} rounded-[10px] flex items-center justify-center text-white`}
          style={{ backgroundColor: preset.primaryColor }}
        >
          <CreditCardIcon className="h-5 w-5" />
        </div>
      );
    }
  }
}
