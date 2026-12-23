import {createOffice} from './office-art.js';

for(const canvas of document.querySelectorAll('#appearance canvas'))createOffice(canvas)(0);
