import React from 'react'
import salesforce from './assets/vendors/salesforce.svg?url'
import veeva from './assets/vendors/veeva.ico?url'
import jotform from './assets/vendors/jotform.png?url'
import medisafe from './assets/vendors/medisafe.svg?url'
import covermymeds from './assets/vendors/covermymeds.png?url'
import mypath from './assets/vendors/mypath.ico?url'
import komodo from './assets/vendors/komodo.webp?url'
import adobe from './assets/vendors/adobe.png?url'
import accredo from './assets/vendors/accredo.png?url'
import cvs from './assets/vendors/cvs.png?url'
import centerwell from './assets/vendors/centerwell.png?url'
import optum from './assets/vendors/optum.ico?url'
import acaria from './assets/vendors/acaria.png?url'
import infucare from './assets/vendors/infucare.png?url'
import optioncare from './assets/vendors/optioncare.png?url'
import soleo from './assets/vendors/soleo.png?url'
import walgreens from './assets/vendors/walgreens.png?url'
import alivia from './assets/vendors/alivia.png?url'

const marks = {
  Salesforce: salesforce,
  Veeva: veeva,
  Jotform: jotform,
  Medisafe: medisafe,
  CoverMyMeds: covermymeds,
  MyPathEnroll: mypath,
  Komodo: komodo,
  Adobe: adobe,
  Accredo: accredo,
  'CVS Specialty': cvs,
  CenterWell: centerwell,
  Optum: optum,
  AcariaHealth: acaria,
  'InfuCare Rx': infucare,
  'Option Care Health': optioncare,
  'Soleo Health': soleo,
  'Walgreens Specialty': walgreens,
  Alivia: alivia,
}

// Match display names only. Keep source data, captions, links and search text intact.
const vendor = new RegExp('\\b(' + Object.keys(marks).join('|') + ')\\b')

export function startsWithVendor(text) {
  return vendor.exec(text)?.index === 0
}

export function vendorText(text) {
  if (!vendor.test(text)) return text
  return text.split(vendor).map((part, index) =>
    index % 2 ? (
      <span className="vendor-name" key={index}>
        <img
          className="vendor-logo"
          src={marks[part]}
          data-vendor={part}
          alt=""
          width="18"
          height="18"
        />
        {part}
      </span>
    ) : (
      part
    ),
  )
}
