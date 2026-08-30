// piper.js où trouver le moteur de voix selon le système

'use strict';

const path = require('path');

const NAMES = {
  win32: 'piper.exe',
  linux: 'piper',
  darwin: 'piper'
};

const VENDORS = {
  win32: ['piper'],
  linux: ['piper-linux-x64', 'piper'],
  darwin: ['piper-darwin', 'piper']
};

function binaryName() {
  return NAMES[process.platform] || 'piper';
}

function vendorDirs(root) {
  const names = VENDORS[process.platform] || ['piper'];
  return names.map((name) => path.join(root, 'vendor', name));
}

module.exports = { binaryName, vendorDirs };
