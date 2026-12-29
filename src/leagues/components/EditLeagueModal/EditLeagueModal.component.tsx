import { FC } from 'react';
import { API } from 'aws-amplify';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Typography,
  Grid,
} from '@material-ui/core';
import CloseIcon from '@material-ui/icons/Close';
import { Formik, Form } from 'formik';
import * as Yup from 'yup';
import { ILeagueWithMembers } from 'store/leagues/types';
import {
  handleRootErrors,
  RootError,
  InputField,
  SelectField,
  CheckboxField,
  LeagueMemberListForm,
} from 'form/components';
import { useDelayedFormValidation } from 'form/hooks';

const Schema = Yup.object({
  leagueKey: Yup.string().required('League key is required').default(''),
  name: Yup.string().required('Name is required').default(''),
  currentSeason: Yup.string().default('none'),
  creatingSeason: Yup.boolean().default(false),
  seasonName: Yup.string()
    .default('')
    .when('creatingSeason', {
      is: true,
      then: Yup.string().trim().required('Enter a season name').max(80),
    }),
  makeCurrent: Yup.boolean().default(true),
  membership: Yup.array()
    .of(Yup.object({ email: Yup.string().required('Member is required') }))
    .default([]),
});

const emptyFormDefaults = Schema.getDefault();
type League = typeof emptyFormDefaults;

export interface EditLeagueModalProps {
  league?: ILeagueWithMembers;
  currentEmail?: string | null;
  open: boolean;
  onSubmit: () => void;
  onCancel: () => void;
}

export const EditLeagueModal: FC<EditLeagueModalProps> = ({ league, currentEmail, open, onSubmit, onCancel }) => {
  const { formikValidationProps, onSubmit: onFormSubmit } = useDelayedFormValidation<League>();
  const formDefaults: League = league
    ? {
        ...emptyFormDefaults,
        currentSeason: league.currentSeasonId ?? 'none',
        leagueKey: league.leagueKey,
        name: league.name,
        membership: [...(league.membership ?? [])],
      }
    : emptyFormDefaults;
  return (
    <Dialog open={open} fullWidth={true} maxWidth="md" onClose={onCancel}>
      <DialogTitle>
        <Box
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <Typography variant="h5" component="h2">
            {league ? `Edit league — ${league.name}` : `Add league`}
          </Typography>
          <IconButton onClick={onCancel}>
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>
      <Formik
        {...formikValidationProps}
        initialValues={formDefaults}
        validationSchema={Schema}
        validate={(values) => {
          if (
            values.creatingSeason &&
            league?.seasons?.some((s) => s.name.toLowerCase() === values.seasonName.trim().toLowerCase())
          ) {
            return { seasonName: 'That name is already in use.' };
          }
        }}
        onSubmit={handleRootErrors(async (values) => {
          if (!league) {
            await API.post('leagues', '/leagues', {
              body: {
                leagueKey: values.leagueKey,
                name: values.name,
              },
            });
          }
          if (!league || JSON.stringify(values.membership) !== JSON.stringify(formDefaults.membership)) {
            await API.patch('leagues', `/leagues/${values.leagueKey}/membership`, {
              body: values.membership,
            });
          }
          if (league && (values.creatingSeason || values.currentSeason !== formDefaults.currentSeason)) {
            await API.patch('leagues', `/leagues/${league.leagueKey}/seasons`, {
              body: values.creatingSeason
                ? { name: values.seasonName.trim(), makeCurrent: values.makeCurrent }
                : { currentSeasonId: values.currentSeason === 'none' ? null : values.currentSeason },
            });
          }
          onSubmit();
        })}
      >
        {(formProps) => (
          <Form onSubmit={onFormSubmit(formProps)}>
            <DialogContent>
              <Grid container spacing={2}>
                <Grid item xs={12}>
                  <RootError formProps={formProps} />
                </Grid>
                {!league && (
                  <>
                    <Grid item xs={12}>
                      <InputField field="leagueKey" label="League key" />
                    </Grid>
                    <Grid item xs={12}>
                      <InputField field="name" label="Name" />
                    </Grid>
                  </>
                )}
                {league && (
                  <Grid item xs={12}>
                    <Typography variant="h6">Seasons</Typography>
                    {formProps.values.creatingSeason ? (
                      <>
                        <InputField
                          field="seasonName"
                          label="New season name"
                          inputProps={{ maxLength: 80 }}
                          autoFocus
                        />
                        <CheckboxField field="makeCurrent" label="Make this the current season" />
                        <Button color="primary" onClick={() => formProps.setFieldValue('creatingSeason', false)}>
                          Cancel new season
                        </Button>
                      </>
                    ) : (
                      <Grid container spacing={2} alignItems="center">
                        <Grid item xs={12} sm={8}>
                          <SelectField
                            field="currentSeason"
                            label="Current season"
                            options={[
                              { value: 'none', label: 'No season' },
                              ...(league.seasons ?? []).map((s) => ({ value: s.id, label: s.name })),
                            ]}
                          />
                          <Typography variant="caption">The default for new games in this league.</Typography>
                        </Grid>
                        <Grid item>
                          <Button
                            color="primary"
                            variant="outlined"
                            disabled={formProps.values.currentSeason !== formDefaults.currentSeason}
                            onClick={() => formProps.setFieldValue('creatingSeason', true)}
                          >
                            Create season
                          </Button>
                        </Grid>
                      </Grid>
                    )}
                  </Grid>
                )}
                <Grid item xs={12}>
                  <LeagueMemberListForm
                    currentEmail={currentEmail}
                    label="Membership"
                    field="membership"
                    rowLabel="Member"
                  />
                </Grid>
              </Grid>
            </DialogContent>
            <DialogActions>
              <Button variant="outlined" color="default" onClick={onCancel}>
                Cancel
              </Button>
              <Button variant="contained" color="primary" type="submit" disabled={formProps.isSubmitting}>
                Save
              </Button>
            </DialogActions>
          </Form>
        )}
      </Formik>
    </Dialog>
  );
};
