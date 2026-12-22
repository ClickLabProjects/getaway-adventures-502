import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!url || !key) {
  throw new Error('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY en .env');
}

export const supabase = createClient(url, key);

export { formatQ, formatFecha, WHATSAPP, whatsappLink } from './formato';
export { asset, SITE_URL, IMG, LOGO, MAPS_URL, INSTAGRAM_URL, INSTAGRAM_DM } from './sitio';
