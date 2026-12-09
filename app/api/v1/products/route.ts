import { products } from '../../../../modules/catalog/domain/products';
export function GET() { return Response.json({products: products.map(p=>({...p,active:false}))}); }
