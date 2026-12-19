import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  MessageCircle,
  Link2,
  ExternalLink,
  Check,
  Heart,
  Star,
  Clock,
  Download,
  Play,
  Globe,
  ClipboardList,
  Gift,
  CreditCard,
  ArrowRight,
  CalendarDays,
  Mail,
  MapPin,
  Phone,
  ShoppingCart,
} from "lucide-react";
import { createElement } from "react";
import type { buttonIcons } from "./button-targets";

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
export type ButtonIconName = (typeof buttonIcons)[number];
export const iconGroups = {
  contact: "Contato e redes",
  navigation: "Navegação",
  actions: "Ações e serviços",
} as const;

export const iconCatalog = {
  phone: [Phone, "Telefone", "contact"],
  whatsapp: [WhatsApp, "WhatsApp", "contact"],
  instagram: [Instagram, "Instagram", "contact"],
  mail: [Mail, "E-mail", "contact"],
  chat: [MessageCircle, "Conversa", "contact"],
  pin: [MapPin, "Localização", "contact"],
  globe: [Globe, "Site", "contact"],
  right: [ArrowRight, "Seta para direita", "navigation"],
  down: [ArrowDown, "Seta para baixo", "navigation"],
  up: [ArrowUp, "Seta para cima", "navigation"],
  left: [ArrowLeft, "Seta para esquerda", "navigation"],
  link: [Link2, "Link", "navigation"],
  external: [ExternalLink, "Link externo", "navigation"],
  download: [Download, "Baixar", "navigation"],
  calendar: [CalendarDays, "Calendário", "actions"],
  clock: [Clock, "Horário", "actions"],
  cart: [ShoppingCart, "Carrinho", "actions"],
  form: [ClipboardList, "Formulário", "actions"],
  check: [Check, "Confirmação", "actions"],
  heart: [Heart, "Coração", "actions"],
  star: [Star, "Estrela", "actions"],
  play: [Play, "Reproduzir", "actions"],
  gift: [Gift, "Presente", "actions"],
  "credit-card": [CreditCard, "Cartão", "actions"],
} as const;
export function iconName(icon: ButtonIconName) {
  return iconCatalog[icon][1];
}
export function ButtonIcon({ name }: { name: ButtonIconName }) {
  return createElement(iconCatalog[name][0], {
    width: "1em",
    height: "1em",
    "aria-hidden": true,
  });
}
