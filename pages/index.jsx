import Journal from '../components/Journal'
import {siteData} from '../lib/book.mjs'
export function getStaticProps(){ return siteData() }
export default Journal
