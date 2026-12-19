import {
  ArrowDown,
  ArrowRight,
  CalendarDays,
  Mail,
  MapPin,
  Phone,
  ShoppingCart,
} from "lucide-react";
import { createElement } from "react";

function Instagram() {
  return (
    <svg
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}
function WhatsApp() {
  return (
    <svg
      width="1em"
      height="1em"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20.5 11.7A8.5 8.5 0 0 1 8 19.2l-4.5 1.2 1.2-4.3A8.5 8.5 0 1 1 20.5 11.7Z" />
      <path d="m9 7 1.3 2.5-1 1.1a7 7 0 0 0 3.8 3.7l1.1-1 2.5 1.2c-.2 1.3-1 1.9-2 1.9-3.4-.3-7.1-3.8-7.5-7.2C7.2 8 7.9 7.2 9 7Z" />
    </svg>
  );
}
import { buttonIcons } from "./button-targets";
const catalog = {
  phone: [Phone, "Telefone"],
  whatsapp: [WhatsApp, "WhatsApp"],
  instagram: [Instagram, "Instagram"],
  mail: [Mail, "E-mail"],
  calendar: [CalendarDays, "Calendário"],
  pin: [MapPin, "Localização"],
  cart: [ShoppingCart, "Carrinho"],
  right: [ArrowRight, "Seta para direita"],
  down: [ArrowDown, "Seta para baixo"],
} as const;
export function iconName(icon: (typeof buttonIcons)[number]) {
  return catalog[icon][1];
}
export function ButtonIcon({ name }: { name: (typeof buttonIcons)[number] }) {
  return createElement(catalog[name][0], {
    width: "1em",
    height: "1em",
    "aria-hidden": true,
  });
}
