import { createFileRoute } from '@tanstack/react-router';
import SpatialAuth from '@/components/spatial/Auth';

export const Route = createFileRoute('/auth')({
  ssr: false,
  head: () => ({ meta: [
    {title: "Sign in — Tron"},
    {name: 'description', content: 'Tron sign in: an entirely 3D crypto exchange with live venue data, original candlestick charts and practice trading.'},
    {property: 'og:title', content: "Sign in — Tron"},
    {property: 'og:description', content: 'Explore Tron sign in in 3D with real market feeds and secured practice order execution.'},
    {property: 'og:type', content: 'website'},
    {name: 'twitter:card', content: 'summary_large_image'},
  ]}),
  component: SpatialAuth,
});

