import { createFileRoute } from '@tanstack/react-router';
import SpatialTrade from '@/components/spatial/Trade';

export const Route = createFileRoute('/trade/$id')({
  ssr: false,
  head: ({params}) => ({ meta: [
    {title: `${params.id.toUpperCase()} Trade — Tron`},
    {name: 'description', content: 'Tron trade: an entirely 3D crypto exchange with live venue data, original candlestick charts and practice trading.'},
    {property: 'og:title', content: `${params.id.toUpperCase()} Trade — Tron`},
    {property: 'og:description', content: 'Explore Tron trade in 3D with real market feeds and secured practice order execution.'},
    {property: 'og:type', content: 'website'},
    {name: 'twitter:card', content: 'summary_large_image'},
  ]}),
  component: TradeRoute,
});
function TradeRoute() { const {id} = Route.useParams(); return <SpatialTrade id={id}/>; }
