import Journal from '../../components/Journal'
import {entries,siteData} from '../../lib/book.mjs'
export function getStaticPaths(){return {paths:entries().map(({slug})=>({params:{slug}})),fallback:false}}
export function getStaticProps({params}){return siteData(params.slug)}
export default Journal
