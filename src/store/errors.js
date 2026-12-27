const emailTaken = () =>
  Object.assign(new Error('An account with this email already exists'), { status: 409 });

module.exports = { emailTaken };
