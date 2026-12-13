import React from 'react';
import { connect } from 'react-redux';
import { bindActionCreators } from 'redux';
import { compose, withProps } from 'recompose';
import { getService, getIrregularOpeningHours, getServiceId } from '../../../selectors/service';
import { selectLocationError } from '../../../selectors/location';
import * as actions from '../../../actions';
import { Form } from '../../../components/form';
import { OCCASIONS } from '../../../Constants/';
import ServiceOpeningHoursEdit from '../serviceForm/openingHours/ServiceOpeningHoursEdit';
import ServiceOpeningHoursView from '../serviceForm/openingHours/ServiceOpeningHoursView';

const ViewComponent = compose(withProps({
  topText: 'OPENING HOURS',
  supportsRecurrence: true,
}))(props => <ServiceOpeningHoursView {...props} />);

const EditComponent = compose(withProps({
  viewMode: false,
  supportsRecurrence: true,
}))(props => <ServiceOpeningHoursEdit {...props} />);

const FormComponent = compose(withProps({
  ViewComponent,
  EditComponent,
  isEditing: value => !Array.isArray(value),
}))(props => <Form {...props} />);

export const mapStateToProps = (state, ownProps) => ({
  resourceData: getService(state, ownProps),
  value: getIrregularOpeningHours(state, ownProps)
    // Recurring closures can carry their own occasion (for example Christmas).
    // Keep them visible alongside the regular schedule so editing cannot drop them.
    .filter(({ occasion, closed, freq }) => occasion === OCCASIONS.COVID19 || (closed && !!freq)),
  id: getServiceId(ownProps),
  resourceLoadError: selectLocationError(state, ownProps),
});

const mapDispatchToProps = (dispatch, ownProps) => ({
  fetchResourceData: bindActionCreators(actions.getLocation, dispatch),
  updateValue: (hours, serviceId, metaDataSection, fieldName) =>
    dispatch(actions.updateService({
      locationId: ownProps.match.params.locationId,
      serviceId,
      params: {
        [fieldName]: hours.map(hoursPart => ({
          closed: false,
          ...hoursPart,
          occasion: hoursPart.occasion || OCCASIONS.COVID19,
        })),
      },
      metaDataSection,
      fieldName,
    })),
});

export default connect(mapStateToProps, mapDispatchToProps)(FormComponent);
