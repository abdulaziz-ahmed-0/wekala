const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } });

counterSchema.statics.next = async function next(key, attempts = 5) {
  // Two requests can reach an empty counter at the same moment. Both try the upsert,
  // one of them loses with a duplicate-key error and simply tries again: the second
  // attempt finds the document the winner created and increments it normally.
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const doc = await this.findOneAndUpdate({ _id: key }, { $inc: { seq: 1 } }, { new: true, upsert: true });
      return doc.seq;
    } catch (err) {
      const raced = err && err.code === 11000;
      if (!raced || attempt === attempts) throw err;
      await new Promise((resolve) => setTimeout(resolve, 5 * attempt));
    }
  }
  return undefined;
};

module.exports = mongoose.model('Counter', counterSchema);
