import {defineConfig} from 'vite';
export default defineConfig({base:'./',build:{target:'es2022',chunkSizeWarningLimit:16000},server:{allowedHosts:true},worker:{format:'es'}});
