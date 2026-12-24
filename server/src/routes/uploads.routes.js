const express = require('express');
const controller = require('../controllers/image.controller');

const router = express.Router();

// Product photos kept in the database. On a host with a writable disk, express.static
// answers first and these requests never get here.
router.get('/:name', controller.show);

module.exports = router;
